<?php

namespace App\Console\Commands;

use App\Models\Bot;
use App\Models\ChatLog;
use App\Services\GoogleService;
use App\Services\TelegramService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class SendTaskReminders extends Command
{
    protected $signature   = 'reminders:send';
    protected $description = 'Отправить напоминания о задачах Google Tasks в Telegram';

    public function __construct(
        private GoogleService   $google,
        private TelegramService $telegram,
    ) {
        parent::__construct();
    }

    public function handle(): int
    {
        $moscowHour = now('Europe/Moscow')->hour;
        if ($moscowHour < 8 || $moscowHour >= 22) {
            $this->line('Ночное время (Москва) — пропускаем.');
            return 0;
        }

        $bots = Bot::where('is_active', true)
            ->where('google_tasks_enabled', true)
            ->whereNotNull('google_access_token')
            ->whereNotNull('telegram_token')
            ->get();

        if ($bots->isEmpty()) {
            $this->line('Нет ботов с Google Tasks.');
            return 0;
        }

        $this->info("Проверяем {$bots->count()} бот(ов)...");

        foreach ($bots as $bot) {
            $this->processBot($bot);
        }

        return 0;
    }

    private function processBot(Bot $bot): void
    {
        // Найти chat_id последнего пользователя
        $lastLog = ChatLog::where('bot_id', $bot->id)
            ->whereNotNull('telegram_user_id')
            ->where('is_test', false)
            ->latest()
            ->first();

        if (!$lastLog) {
            $this->line("  Бот #{$bot->id} — нет пользователей, пропуск.");
            return;
        }

        $chatId = $lastLog->telegram_user_id;

        // Проверить кэш — уже отправляли сегодня?
        $today    = now('Europe/Moscow')->format('Y-m-d');
        $cacheKey = "reminder:{$bot->id}:{$chatId}:{$today}";

        if (Cache::has($cacheKey)) {
            $this->line("  Бот #{$bot->id} — уже отправлено сегодня, пропуск.");
            return;
        }

        // Получить задачи из Google Tasks
        try {
            $tasks = $this->google->listTasks($bot);
        } catch (\Exception $e) {
            $this->warn("  Бот #{$bot->id} — ошибка Google Tasks: {$e->getMessage()}");
            Log::warning('Reminder: Google Tasks error', ['bot_id' => $bot->id, 'error' => $e->getMessage()]);
            return;
        }

        if (empty($tasks)) {
            $this->line("  Бот #{$bot->id} — задач нет.");
            return;
        }

        // Фильтровать: просроченные + на сегодня
        $todayDate    = now('Europe/Moscow')->format('Y-m-d');
        $overdue      = [];
        $dueToday     = [];

        foreach ($tasks as $task) {
            if (empty($task['due'])) continue;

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

        if (empty($overdue) && empty($dueToday)) {
            $this->line("  Бот #{$bot->id} — нет задач на сегодня или просроченных.");
            return;
        }

        // Сформировать сообщение
        $lines = ["⏰ <b>Напоминание о задачах</b>\n"];

        if (!empty($overdue)) {
            $lines[] = "🔴 <b>Просроченные:</b>";
            foreach ($overdue as $t) {
                $due = (new \DateTime($t['due']))->format('d.m');
                $lines[] = "  • {$t['title']} (до {$due})";
            }
        }

        if (!empty($dueToday)) {
            if (!empty($overdue)) $lines[] = "";
            $lines[] = "📋 <b>На сегодня:</b>";
            foreach ($dueToday as $t) {
                $lines[] = "  • {$t['title']}";
            }
        }

        $total = count($overdue) + count($dueToday);
        $lines[] = "\n💡 <i>Скажите «мои задачи» чтобы увидеть полный список</i>";

        $message = implode("\n", $lines);

        // Отправить
        try {
            $this->telegram->sendMessage($bot->telegram_token, $chatId, $message);

            // Закэшировать до конца дня (Москва)
            Cache::put($cacheKey, true, now('Europe/Moscow')->endOfDay());

            $this->info("  ✓ Бот #{$bot->id} — отправлено {$total} задач пользователю {$chatId}");
            Log::info('Reminder sent', [
                'bot_id'  => $bot->id,
                'chat_id' => $chatId,
                'overdue' => count($overdue),
                'today'   => count($dueToday),
            ]);
        } catch (\Exception $e) {
            $this->error("  Бот #{$bot->id} — ошибка отправки: {$e->getMessage()}");
            Log::error('Reminder send failed', ['bot_id' => $bot->id, 'error' => $e->getMessage()]);
        }
    }
}
