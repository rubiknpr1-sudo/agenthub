<?php

namespace App\Console\Commands;

use App\Models\Bot;
use App\Models\ChatLog;
use App\Services\GoogleService;
use App\Services\LLMService;
use App\Services\MailService;
use App\Services\TelegramService;
use App\Services\WeatherService;
use App\Services\TenderService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class MorningBriefing extends Command
{
    protected $signature   = 'morning:send {--force : Отправить независимо от времени}';
    protected $description = 'Отправить утренний брифинг пользователям ботов';

    public function __construct(
        private GoogleService   $google,
        private TelegramService $telegram,
        private LLMService      $llm,
        private MailService     $mail,
        private WeatherService  $weather,
        private TenderService   $tenders,
    ) {
        parent::__construct();
    }

    public function handle(): int
    {
        $bots = Bot::where('is_active', true)
            ->where('morning_enabled', true)
            ->whereNotNull('telegram_token')
            ->get();

        if ($bots->isEmpty()) {
            $this->line('Нет ботов с утренним брифингом.');
            return 0;
        }

        foreach ($bots as $bot) {
            try {
                $this->processBot($bot);
            } catch (\Exception $e) {
                Log::error("Morning briefing error bot#{$bot->id}", ['error' => $e->getMessage()]);
                $this->error("  Бот #{$bot->id} — ошибка: {$e->getMessage()}");
            }
        }

        return 0;
    }

    private function processBot(Bot $bot): void
    {
        // Проверяем совпадение текущей минуты с morning_time в таймзоне бота
        $tz  = $bot->morning_timezone ?: 'Europe/Moscow';
        $now = now($tz);
        $currentTime = $now->format('H:i');

        if (!$this->option('force')) {
            $scheduled = \Carbon\Carbon::createFromFormat('H:i', $bot->morning_time, $tz)
                ->setDate($now->year, $now->month, $now->day);
            $diffMinutes = (int) abs($now->diffInMinutes($scheduled));
            $isPast = $now->greaterThanOrEqualTo($scheduled);
            // Отправляем только в окне: от 0 до 5 минут ПОСЛЕ запланированного времени
            if (!$isPast || $diffMinutes > 5) {
                return;
            }
        }

        // Проверка: уже отправлен сегодня? (atomic lock — ставим ДО отправки)
        $today = $now->format('Y-m-d');
        $lockKey = "morning_bot:{$bot->id}:{$today}";
        if (!$this->option('force') && !Cache::add($lockKey, true, $now->copy()->endOfDay())) {
            return;
        }

        // Если указан owner_telegram_id — шлём только владельцу, иначе всем активным за 30 дней
        if ($bot->owner_telegram_id) {
            $chatIds = [$bot->owner_telegram_id];
        } else {
            $chatIds = ChatLog::where('bot_id', $bot->id)
                ->whereNotNull('telegram_user_id')
                ->where('is_test', false)
                ->where('created_at', '>=', $now->copy()->subDays(30))
                ->distinct()
                ->pluck('telegram_user_id')
                ->toArray();
        }

        if (empty($chatIds)) {
            $this->line("  Бот #{$bot->id} — нет активных пользователей, пропуск.");
            return;
        }

        $today = $now->format('Y-m-d');
        $count = count($chatIds);
        $this->info("  Бот #{$bot->id} — {$count} пользователей, собираем данные...");

        $this->info("  Бот #{$bot->id} — собираем данные для брифинга...");

        // Собираем данные
        $briefingData = [];

        // Задачи
        if ($bot->morning_tasks && $bot->google_access_token && $bot->google_tasks_enabled) {
            try {
                $tasks = $this->google->listTasks($bot);
                if (!empty($tasks)) {
                    $todayDate = $now->format('Y-m-d');
                    $overdue   = [];
                    $dueToday  = [];
                    $upcoming  = [];

                    foreach ($tasks as $task) {
                        if (empty($task['due'])) {
                            $upcoming[] = $task;
                            continue;
                        }
                        try {
                            $dueDate = (new \DateTime($task['due']))->format('Y-m-d');
                        } catch (\Exception $e) {
                            continue;
                        }
                        if ($dueDate < $todayDate) {
                            $overdue[] = $task;
                        } elseif ($dueDate === $todayDate) {
                            $dueToday[] = $task;
                        }
                    }

                    $taskLines = [];
                    if (!empty($overdue)) {
                        $taskLines[] = 'Просроченные задачи:';
                        foreach ($overdue as $t) {
                            $due = (new \DateTime($t['due']))->format('d.m');
                            $taskLines[] = "- {$t['title']} (просрочено, до {$due})";
                        }
                    }
                    if (!empty($dueToday)) {
                        $taskLines[] = 'Задачи на сегодня:';
                        foreach ($dueToday as $t) {
                            $taskLines[] = "- {$t['title']}";
                        }
                    }
                    if (!empty($upcoming)) {
                        $taskLines[] = 'Задачи без даты:';
                        foreach (array_slice($upcoming, 0, 5) as $t) {
                            $taskLines[] = "- {$t['title']}";
                        }
                    }

                    if (!empty($taskLines)) {
                        $briefingData['tasks'] = implode("\n", $taskLines);
                    }
                }
            } catch (\Exception $e) {
                Log::warning("Morning: Google Tasks error bot#{$bot->id}", ['error' => $e->getMessage()]);
            }
        }

        // Календарь
        if ($bot->morning_calendar && $bot->google_access_token && $bot->google_calendar_enabled) {
            try {
                $events = $this->google->listCalendarEvents($bot, '', 10);
                if (!empty($events)) {
                    $eventLines = ['События на сегодня:'];
                    foreach ($events as $event) {
                        $summary = $event['summary'] ?? 'Без названия';
                        $start   = $event['start']['dateTime'] ?? $event['start']['date'] ?? '';
                        if ($start && str_contains($start, 'T')) {
                            $time = (new \DateTime($start))->format('H:i');
                            $eventLines[] = "- {$time} — {$summary}";
                        } else {
                            $eventLines[] = "- {$summary} (весь день)";
                        }
                    }
                    $briefingData['calendar'] = implode("\n", $eventLines);
                }
            } catch (\Exception $e) {
                Log::warning("Morning: Calendar error bot#{$bot->id}", ['error' => $e->getMessage()]);
            }
        }

        // Почта
        if ($bot->morning_mail && $bot->mail_email && $bot->mail_password) {
            try {
                $emails = $this->mail->listUnreadEmails($bot, 5);
                if (!empty($emails)) {
                    $mailLines = ["Непрочитанных писем: " . count($emails)];
                    foreach ($emails as $email) {
                        $from    = $email['from'] ?? 'Неизвестный';
                        $subject = $email['subject'] ?? 'Без темы';
                        $mailLines[] = "- От: {$from} — {$subject}";
                    }
                    $briefingData['mail'] = implode("\n", $mailLines);
                }
            } catch (\Exception $e) {
                Log::warning("Morning: Mail error bot#{$bot->id}", ['error' => $e->getMessage()]);
            }
        }

// Погода
        if ($bot->weather_lat && $bot->weather_lon) {
            try {
                $weatherData = $this->weather->getWeather($bot->weather_lat, $bot->weather_lon, $tz);
                if ($weatherData) {
                    $briefingData['weather'] = $this->weather->formatMorning(
                        $weatherData,
                        $bot->weather_city ?: 'вашем городе'
                    );
                }
            } catch (\Exception $e) {
                Log::warning("Morning: Weather error bot#{$bot->id}", ['error' => $e->getMessage()]);
            }
        }

        // Тендеры (жмых/шрот)
        if ($bot->id === 4) {
            try {
                $tenderLots = $this->tenders->fetchNewTenders();
                $tenderText = $this->tenders->formatForBriefing($tenderLots);
                if (!empty($tenderText)) {
                    $briefingData['tenders'] = $tenderText;
                }
            } catch (\Exception $e) {
                Log::warning("Morning: Tenders error bot#{$bot->id}", ['error' => $e->getMessage()]);
            }
        }

        // Формируем prompt для LLM
        $days   = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
        $months = ['','января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
        $dateStr = $now->day . ' ' . $months[$now->month] . ' ' . $now->year . ' г., ' . $days[$now->dayOfWeek];

        $dataBlock = '';
        if (!empty($briefingData)) {
            $dataBlock = "\n\nДанные пользователя на сегодня:\n";
            if (isset($briefingData['tasks'])) {
                $dataBlock .= "\n📋 ЗАДАЧИ:\n{$briefingData['tasks']}\n";
            }
            if (isset($briefingData['calendar'])) {
                $dataBlock .= "\n📅 КАЛЕНДАРЬ:\n{$briefingData['calendar']}\n";
            }
            if (isset($briefingData['mail'])) {
                $dataBlock .= "\n✉️ ПОЧТА:\n{$briefingData['mail']}\n";
            }
            if (isset($briefingData['weather'])) {
                $dataBlock .= "\n🌤️ ПОГОДА:\n{$briefingData['weather']}\n";
            }
            if (isset($briefingData['tenders'])) {
                $dataBlock .= "\n📋 ТЕНДЕРЫ:\n{$briefingData['tenders']}\n";
            }
        }

        $systemPrompt = ($bot->system_prompt ?? '') . "\n\n"
            . "Сейчас утро {$dateStr}, время {$currentTime}. "
            . "Ты отправляешь пользователю утреннее приветствие — первое сообщение за день. "
            . "Будь тёплым, дружелюбным, кратким. Используй эмодзи уместно. "
            . "Если есть данные о задачах/календаре/почте/погоде — обязательно упомяни каждый пункт. Если есть погода — скажи температуру и условия. "
            . "Если данных нет — просто поприветствуй и предложи помощь. "
            . "ВАЖНО: пиши ТОЛЬКО обычным текстом. Запрещено использовать символы **, *, __, _, #, ` для форматирования. Никакого markdown. Только текст и эмодзи без форматирования. "
            . "Максимум 500 символов.";

        $userMessage = "Отправь мне утренний брифинг.{$dataBlock}";

        // Вызов LLM
        try {
            $result = $this->llm->chat(
                provider: $bot->llm_provider,
                apiKey: $bot->llm_api_key,
                model: $bot->llm_model,
                systemPrompt: $systemPrompt,
                history: [['role' => 'user', 'content' => $userMessage]],
            );

            $reply = $this->stripMarkdown($result['text'] ?? '');
            if (!$reply) {
                $this->warn("  Бот #{$bot->id} — LLM вернул пустой ответ.");
                return;
            }

            // Отправляем каждому пользователю
            foreach ($chatIds as $chatId) {
                $this->telegram->sendMessage($bot->telegram_token, $chatId, $reply);
                Log::info('Morning briefing sent', [
                    'bot_id'  => $bot->id,
                    'chat_id' => $chatId,
                    'has_tasks'    => isset($briefingData['tasks']),
                    'has_calendar' => isset($briefingData['calendar']),
                    'has_mail'     => isset($briefingData['mail']),
                    'has_weather'  => isset($briefingData['weather']),
                    'has_tenders'  => isset($briefingData['tenders']),
                ]);
                $this->info("  ✓ Бот #{$bot->id} chat#{$chatId} — утренний брифинг отправлен");
            }
            // Лок уже установлен через Cache::add до отправки

        } catch (\Exception $e) {
            Log::error("Morning: LLM error bot#{$bot->id}", ['error' => $e->getMessage()]);
            $this->error("  Бот #{$bot->id} — ошибка LLM: {$e->getMessage()}");
        }
    }

    private function stripMarkdown(string $text): string
    {
        // Убираем жирный: **text** и __text__
        $text = preg_replace('/\*\*(.+?)\*\*/su', '$1', $text);
        $text = preg_replace('/__(.+?)__/su', '$1', $text);
        // Убираем курсив: *text* и _text_
        $text = preg_replace('/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/su', '$1', $text);
        $text = preg_replace('/(?<!_)_(?!_)(.+?)(?<!_)_(?!_)/su', '$1', $text);
        // Убираем заголовки: ## Текст
        $text = preg_replace('/^#{1,6}\s+/mu', '', $text);
        // Убираем блоки кода: ```...```
        $text = preg_replace('/```[\s\S]*?```/', '', $text);
        // Убираем инлайн-код: `text`
        $text = preg_replace('/`(.+?)`/u', '$1', $text);
        return trim($text);
    }

}