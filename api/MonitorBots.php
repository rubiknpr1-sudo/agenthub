<?php

namespace App\Console\Commands;

use App\Models\Bot;
use App\Services\MessageProcessor;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class MonitorBots extends Command
{
    protected $signature   = 'bots:monitor';
    protected $description = 'Check PM2 polling processes and restart if crashed';

    public function handle(MessageProcessor $processor): int
    {
        $bots = Bot::where('is_active', true)
            ->whereNotNull('telegram_token')
            ->get();

        if ($bots->isEmpty()) {
            $this->line('No active bots.');
            return 0;
        }

        foreach ($bots as $bot) {
            $name = "bot-poll-{$bot->id}";

            exec("pm2 show {$name} 2>&1", $output, $code);
            $text = implode("\n", $output);
            $output = []; // reset for next iteration

            // Skip if process doesn't exist (not managed by PM2)
            if ($code !== 0 || str_contains($text, 'doesn\'t exist')) {
                continue;
            }

            // Check if errored
            if (str_contains($text, 'errored') || str_contains($text, 'stopped')) {
                $status = str_contains($text, 'errored') ? 'errored' : 'stopped';
                $this->warn("Bot #{$bot->id} ({$bot->name}): {$status} — restarting...");

                Log::warning("MonitorBots: bot#{$bot->id} {$status}, restarting", ['bot_name' => $bot->name]);

                exec("pm2 restart {$name} 2>&1", $restartOutput, $restartCode);

                if ($restartCode === 0) {
                    $this->info("  Restarted successfully.");
                    $processor->notifyAdmin($bot, 'polling_crash', "Process {$name} was {$status}. Auto-restarted.");
                } else {
                    $msg = implode("\n", $restartOutput);
                    $this->error("  Restart failed: {$msg}");
                    $processor->notifyAdmin($bot, 'polling_crash', "Process {$name} was {$status}. Restart FAILED: {$msg}");
                }
            }
        }

        return 0;
    }
}
