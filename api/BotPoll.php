<?php

namespace App\Console\Commands;

use App\Models\Bot;
use App\Services\MessageProcessor;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class BotPoll extends Command
{
    protected $signature   = 'bot:poll {botId : ID бота}';
    protected $description = 'Long polling для Telegram бота';

    public function __construct(
        private MessageProcessor $processor,
    ) {
        parent::__construct();
    }

    public function handle(): int
    {
        $botId = (int) $this->argument('botId');
        $bot   = Bot::find($botId);

        if (!$bot || !$bot->telegram_token) {
            $this->error("Бот #{$botId} не найден или нет Telegram token.");
            return 1;
        }

        $this->info("▶ Polling бот #{$botId} «{$bot->name}»");
        $offset = 0;

        while (true) {
            static $tick = 0;
            if (++$tick % 30 === 0) {
                $bot->refresh();
                if (!$bot->is_active) {
                    $this->warn("Бот деактивирован.");
                    return 0;
                }
            }

            try {
                $updates = $this->getUpdates($bot->telegram_token, $offset);
            } catch (\Exception $e) {
                $this->error("getUpdates: " . $e->getMessage());
                sleep(5);
                continue;
            }

            foreach ($updates as $update) {
                $offset  = $update['update_id'] + 1;
                $message = $update['message'] ?? null;
                if (!$message) continue;

                $chatId   = $message['chat']['id'] ?? null;
                $text     = $message['text'] ?? $message['caption'] ?? '(media)';
                $this->line("  → [{$chatId}] {$text}");

                try {
                    $this->processor->process($bot, $message);
                } catch (\Exception $e) {
                    Log::error("BotPoll process error bot#{$botId}", ['error' => $e->getMessage()]);
                    $this->error("  ✗ " . $e->getMessage());
                    $this->processor->notifyAdmin($bot, 'polling_crash', "Message processing failed: " . $e->getMessage());
                }
            }

            if (empty($updates)) sleep(1);
        }

        return 0;
    }

    private function getUpdates(string $token, int $offset): array
    {
        $r = Http::timeout(35)->get(
            "https://api.telegram.org/bot{$token}/getUpdates",
            ['offset' => $offset, 'timeout' => 30, 'allowed_updates' => ['message']]
        );
        if (!$r->ok()) throw new \Exception($r->body());
        $data = $r->json();
        if (!($data['ok'] ?? false)) throw new \Exception($data['description'] ?? 'Unknown error');
        return $data['result'] ?? [];
    }
}
