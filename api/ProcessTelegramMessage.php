<?php

namespace App\Jobs;

use App\Models\Bot;
use App\Services\MessageProcessor;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;

class ProcessTelegramMessage implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries   = 2;
    public int $timeout = 120;

    public function __construct(
        public int   $botId,
        public array $message,
    ) {}

    public function handle(MessageProcessor $processor): void
    {
        $bot = Bot::find($this->botId);

        if (!$bot || !$bot->is_active) {
            Log::info('ProcessTelegramMessage: bot inactive or not found', ['bot_id' => $this->botId]);
            return;
        }

        try {
            $processor->process($bot, $this->message);
        } catch (\Exception $e) {
            Log::error('ProcessTelegramMessage failed', [
                'bot_id' => $this->botId,
                'error'  => $e->getMessage(),
            ]);
            $processor->notifyAdmin($bot, 'webhook_error', $e->getMessage());
        }
    }
}
