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
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class EveningBriefing extends Command
{
    protected $signature   = 'evening:send {--force : Отправить независимо от времени}';
    protected $description = 'Отправить вечерний брифинг пользователям ботов';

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
            ->where('evening_enabled', true)
            ->whereNotNull('telegram_token')
            ->get();

        if ($bots->isEmpty()) {
            $this->line('Нет ботов с вечерним брифингом.');
            return 0;
        }

        foreach ($bots as $bot) {
            try {
                $this->processBot($bot);
            } catch (\Exception $e) {
                Log::error("Evening briefing error bot#{$bot->id}", ['error' => $e->getMessage()]);
                $this->error("  Бот #{$bot->id} — ошибка: {$e->getMessage()}");
            }
        }

        return 0;
    }

    private function processBot(Bot $bot): void
    {
        $tz  = $bot->morning_timezone ?: 'Europe/Moscow';
        $now = now($tz);
        $currentTime = $now->format('H:i');

        // Проверяем время: в окне 0–5 минут после запланированного
        if (!$this->option('force')) {
            $scheduled = \Carbon\Carbon::createFromFormat('H:i', $bot->evening_time, $tz)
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
        $lockKey = "evening_bot:{$bot->id}:{$today}";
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

        $briefingData = [];

        // ═══ Задачи: итоги дня ═══
        if ($bot->evening_tasks && $bot->google_access_token && $bot->google_tasks_enabled) {
            try {
                $token = $this->google->ensureValidToken($bot);
                $todayStart = $now->copy()->startOfDay()->toRfc3339String();

                // Завершённые за сегодня
                $completedResponse = Http::withToken($token)
                    ->timeout(15)
                    ->get('https://www.googleapis.com/tasks/v1/lists/@default/tasks', [
                        'showCompleted' => 'true',
                        'showHidden'    => 'true',
                        'completedMin'  => $todayStart,
                        'maxResults'    => 50,
                    ]);
                $allTasks = $completedResponse->json('items', []);

                $completed = [];
                $remaining = [];

                foreach ($allTasks as $task) {
                    if (($task['status'] ?? '') === 'completed') {
                        $completed[] = $task;
                    }
                }

                // Оставшиеся активные
                $activeTasks = $this->google->listTasks($bot);
                foreach ($activeTasks as $task) {
                    $remaining[] = $task;
                }

                $taskLines = [];

                if (!empty($completed)) {
                    $taskLines[] = "Выполнено сегодня (" . count($completed) . "):";
                    foreach ($completed as $t) {
                        $taskLines[] = "✅ " . ($t['title'] ?? 'Без названия');
                    }
                }

                if (!empty($remaining)) {
                    if (!empty($taskLines)) $taskLines[] = '';
                    $taskLines[] = "Осталось (" . count($remaining) . "):";
                    foreach (array_slice($remaining, 0, 10) as $t) {
                        $due = '';
                        if (!empty($t['due'])) {
                            try {
                                $dueDate = (new \DateTime($t['due']))->format('d.m');
                                $due = " (до {$dueDate})";
                            } catch (\Exception $e) {}
                        }
                        $taskLines[] = "⬜ " . ($t['title'] ?? 'Без названия') . $due;
                    }
                }

                if (empty($completed) && empty($remaining)) {
                    $taskLines[] = 'Задач на сегодня не было.';
                }

                $briefingData['tasks'] = implode("\n", $taskLines);

            } catch (\Exception $e) {
                Log::warning("Evening: Google Tasks error bot#{$bot->id}", ['error' => $e->getMessage()]);
            }
        }

        // ═══ Календарь: завтра ═══
        if ($bot->evening_calendar && $bot->google_access_token && $bot->google_calendar_enabled) {
            try {
                $token = $this->google->ensureValidToken($bot);

                $tomorrowStart = $now->copy()->addDay()->startOfDay()->toRfc3339String();
                $tomorrowEnd   = $now->copy()->addDay()->endOfDay()->toRfc3339String();

                $response = Http::withToken($token)
                    ->timeout(15)
                    ->get('https://www.googleapis.com/calendar/v3/calendars/primary/events', [
                        'maxResults'   => 10,
                        'orderBy'      => 'startTime',
                        'singleEvents' => 'true',
                        'timeMin'      => $tomorrowStart,
                        'timeMax'      => $tomorrowEnd,
                    ]);
                $events = $response->json('items', []);

                if (!empty($events)) {
                    $eventLines = ['События на завтра:'];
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
                } else {
                    $briefingData['calendar'] = 'На завтра событий нет — свободный день.';
                }
            } catch (\Exception $e) {
                Log::warning("Evening: Calendar error bot#{$bot->id}", ['error' => $e->getMessage()]);
            }
        }

        // ═══ Почта ═══
        if ($bot->evening_mail && $bot->mail_email && $bot->mail_password) {
            try {
                $emails = $this->mail->listUnreadEmails($bot, 5);
                if (!empty($emails)) {
                    $mailLines = ["Непрочитанных писем: " . count($emails)];
                    foreach (array_slice($emails, 0, 3) as $email) {
                        $from    = $email['from'] ?? 'Неизвестный';
                        $subject = $email['subject'] ?? 'Без темы';
                        $mailLines[] = "- От: {$from} — {$subject}";
                    }
                    $briefingData['mail'] = implode("\n", $mailLines);
                }
            } catch (\Exception $e) {
                Log::warning("Evening: Mail error bot#{$bot->id}", ['error' => $e->getMessage()]);
            }
        }

        // ═══ Погода на завтра ═══
        if ($bot->weather_lat && $bot->weather_lon) {
            try {
                $weatherData = $this->weather->getWeather($bot->weather_lat, $bot->weather_lon, $tz);
                if ($weatherData) {
                    $briefingData['weather'] = $this->weather->formatEvening(
                        $weatherData,
                        $bot->weather_city ?: 'вашем городе'
                    );
                }
            } catch (\Exception $e) {
                Log::warning("Evening: Weather error bot#{$bot->id}", ['error' => $e->getMessage()]);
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
                Log::warning("Evening: Tenders error bot#{$bot->id}", ['error' => $e->getMessage()]);
            }
        }

        // ═══ Формируем prompt для LLM ═══
        $days   = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
        $months = ['','января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
        $dateStr = $now->day . ' ' . $months[$now->month] . ' ' . $now->year . ' г., ' . $days[$now->dayOfWeek];

        $tomorrowDayName = $days[$now->copy()->addDay()->dayOfWeek];

        $dataBlock = '';
        if (!empty($briefingData)) {
            $dataBlock = "\n\nДанные пользователя:\n";
            if (isset($briefingData['tasks'])) {
                $dataBlock .= "\n📋 ИТОГИ ДНЯ (ЗАДАЧИ):\n{$briefingData['tasks']}\n";
            }
            if (isset($briefingData['calendar'])) {
                $dataBlock .= "\n📅 ЗАВТРА ({$tomorrowDayName}) КАЛЕНДАРЬ:\n{$briefingData['calendar']}\n";
            }
            if (isset($briefingData['mail'])) {
                $dataBlock .= "\n✉️ ПОЧТА:\n{$briefingData['mail']}\n";
            }
            if (isset($briefingData['weather'])) {
                $dataBlock .= "\n🌤️ ПОГОДА НА ЗАВТРА:\n{$briefingData['weather']}\n";
            }
            if (isset($briefingData['tenders'])) {
                $dataBlock .= "\n📋 ТЕНДЕРЫ:\n{$briefingData['tenders']}\n";
            }
        }

        $systemPrompt = ($bot->system_prompt ?? '') . "\n\n"
            . "Сейчас вечер {$dateStr}, время {$currentTime}. "
            . "Ты отправляешь пользователю вечерний брифинг — итоги дня и планы на завтра. "
            . "Подведи итоги: что было сделано, что осталось, похвали за выполненные задачи. "
            . "Если есть события на завтра — кратко расскажи. "
            . "Если есть прогноз погоды на завтра — обязательно упомяни: температуру, условия, нужна ли куртка или зонт. "
            . "Будь тёплым, дружелюбным, поддерживающим. Используй эмодзи уместно. "
            . "Пожелай хорошего вечера и отдыха. "
            . "ВАЖНО: пиши ТОЛЬКО обычным текстом. Запрещено использовать символы **, *, __, _, #, ` для форматирования. Никакого markdown. Только текст и эмодзи без форматирования. "
            . "Максимум 600 символов.";

        $userMessage = "Отправь мне вечерний брифинг — итоги дня и планы на завтра.{$dataBlock}";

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

            foreach ($chatIds as $chatId) {
                $cacheKey = "evening:{$bot->id}:{$chatId}:{$today}";
                if (Cache::has($cacheKey)) {
                    $this->line("  Бот #{$bot->id} chat#{$chatId} — уже отправлен сегодня.");
                    continue;
                }
                $this->telegram->sendMessage($bot->telegram_token, $chatId, $reply);
                Cache::put($cacheKey, true, $now->copy()->endOfDay());
                $this->info("  ✓ Бот #{$bot->id} chat#{$chatId} — вечерний брифинг отправлен");
            }
            // Лок уже установлен через Cache::add до отправки
            Log::info('Evening briefing sent', [
                'bot_id'       => $bot->id,
                'chat_id'      => $chatId,
                'has_tasks'    => isset($briefingData['tasks']),
                'has_calendar' => isset($briefingData['calendar']),
                'has_mail'     => isset($briefingData['mail']),
                'has_weather'  => isset($briefingData['weather']),
                'has_tenders'  => isset($briefingData['tenders']),
            ]);

        } catch (\Exception $e) {
            Log::error("Evening: LLM error bot#{$bot->id}", ['error' => $e->getMessage()]);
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