<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\ProcessTelegramMessage;
use App\Models\Bot;
use App\Services\TelegramService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class TelegramController extends Controller
{
    public function __construct(
        private TelegramService $telegram,
    ) {}

    // ── Webhook (async — мгновенный 200 OK, обработка через Job) ──────

    public function webhook(Request $request, int $botId, string $secret): \Illuminate\Http\Response
    {
        $bot = Bot::find($botId);

        if (!$bot || !$bot->is_active) {
            return response('', 200);
        }

        $expectedSecret = substr(md5($bot->id . $bot->telegram_token), 0, 16);
        if ($secret !== $expectedSecret) {
            return response('', 200);
        }

        $update  = $request->all();
        $message = $update['message'] ?? null;
        if (!$message) {
            return response('', 200);
        }

        Log::info('Telegram webhook', ['bot_id' => $botId, 'chat_id' => $message['chat']['id'] ?? null]);

        // Dispatch Job — обработка в фоне через Redis queue
        ProcessTelegramMessage::dispatch($botId, $message);

        return response('', 200);
    }

    // ── Webhook управление ────────────────────────────────────────────

    public function register(Request $request, Bot $bot): \Illuminate\Http\JsonResponse
    {
        if (!$bot->telegram_token) {
            return response()->json(['error' => 'Telegram token не настроен'], 422);
        }

        $secret     = substr(md5($bot->id . $bot->telegram_token), 0, 16);
        $webhookUrl = rtrim(config('app.url'), '/') . "/api/telegram/webhook/{$bot->id}/{$secret}";
        $result = $this->telegram->setWebhook($bot->telegram_token, $webhookUrl);

        return response()->json(['webhook_url' => $webhookUrl, 'telegram' => $result]);
    }

    public function unregister(Bot $bot): \Illuminate\Http\JsonResponse
    {
        if (!$bot->telegram_token) {
            return response()->json(['error' => 'Telegram token не настроен'], 422);
        }
        return response()->json($this->telegram->deleteWebhook($bot->telegram_token));
    }

    public function status(Bot $bot): \Illuminate\Http\JsonResponse
    {
        if (!$bot->telegram_token) {
            return response()->json(['error' => 'Telegram token не настроен'], 422);
        }
        return response()->json($this->telegram->getWebhookInfo($bot->telegram_token));
    }
}
