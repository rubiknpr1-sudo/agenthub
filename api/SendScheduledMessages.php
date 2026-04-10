<?php

namespace App\Console\Commands;

use App\Models\ChatLog;
use App\Models\ScheduledMessage;
use App\Services\TelegramService;
use Illuminate\Console\Command;

class SendScheduledMessages extends Command
{
    protected $signature = 'messages:send-scheduled';
    protected $description = 'Process and send scheduled messages';

    public function __construct(private TelegramService $telegram)
    {
        parent::__construct();
    }

    public function handle(): void
    {
        $messages = ScheduledMessage::where('status', 'active')
            ->where('next_send_at', '<=', now())
            ->with('bot')
            ->get();

        if ($messages->isEmpty()) return;

        $this->info("Found {$messages->count()} message(s) to send");

        foreach ($messages as $msg) {
            $bot = $msg->bot;
            if (!$bot || !$bot->telegram_token) {
                $msg->update(['status' => 'failed']);
                $this->error("Message #{$msg->id}: bot missing or no token");
                continue;
            }

            try {
                $sent = 0;
                $failed = 0;

                if ($msg->target_type === 'user' && $msg->target_id) {
                    // Отправка конкретному пользователю
                    try {
                        $this->telegram->sendMessage($bot->telegram_token, $msg->target_id, $msg->message);
                        $sent++;
                    } catch (\Exception $e) {
                        $failed++;
                        $this->error("  User {$msg->target_id}: {$e->getMessage()}");
                    }
                } else {
                    // Рассылка всем пользователям бота
                    $userIds = ChatLog::where('bot_id', $bot->id)
                        ->where('is_test', false)
                        ->where('telegram_user_id', '!=', 'admin_test')
                        ->distinct()
                        ->pluck('telegram_user_id');

                    $this->info("  Sending to {$userIds->count()} user(s)");

                    foreach ($userIds as $userId) {
                        try {
                            $this->telegram->sendMessage($bot->telegram_token, $userId, $msg->message);
                            $sent++;
                            usleep(50000); // 50ms задержка от rate limits
                        } catch (\Exception $e) {
                            $failed++;
                            $this->warn("  User {$userId}: {$e->getMessage()}");
                        }
                    }
                }

                $msg->sent_count += $sent;
                $msg->failed_count += $failed;
                $msg->last_sent_at = now();

                // Следующая отправка
                if ($msg->schedule_type === 'once') {
                    $msg->status = 'completed';
                } elseif ($msg->schedule_type === 'daily') {
                    $msg->next_send_at = $msg->next_send_at->addDay();
                } elseif ($msg->schedule_type === 'weekly') {
                    $msg->next_send_at = $msg->next_send_at->addWeek();
                }

                $msg->save();
                $this->info("Message #{$msg->id}: sent={$sent}, failed={$failed}");

            } catch (\Exception $e) {
                $msg->increment('failed_count');
                $this->error("Message #{$msg->id}: {$e->getMessage()}");
            }
        }
    }
}
