<?php
namespace App\Services;

use Illuminate\Support\Facades\Http;

class TelegramService
{
    public function sendMessage(string $token, int|string $chatId, string $text): void
    {
        Http::post("https://api.telegram.org/bot{$token}/sendMessage", [
            'chat_id'    => $chatId,
            'text'       => $text,
            'parse_mode' => 'HTML',
        ]);
    }

    public function setWebhook(string $token, string $url): array
    {
        $response = Http::post("https://api.telegram.org/bot{$token}/setWebhook", [
            'url'                  => $url,
            'allowed_updates'      => ['message'],
            'drop_pending_updates' => true,
        ]);
        return $response->json();
    }

    public function deleteWebhook(string $token): array
    {
        $response = Http::post("https://api.telegram.org/bot{$token}/deleteWebhook");
        return $response->json();
    }

    public function getWebhookInfo(string $token): array
    {
        $response = Http::get("https://api.telegram.org/bot{$token}/getWebhookInfo");
        return $response->json();
    }

    public function sendTyping(string $token, int|string $chatId): void
    {
        Http::post("https://api.telegram.org/bot{$token}/sendChatAction", [
            'chat_id' => $chatId,
            'action'  => 'typing',
        ]);
    }

    /**
     * Получить URL файла из Telegram (для voice, photo, document и т.д.)
     */
    public function getFileUrl(string $token, string $fileId): ?string
    {
        $response = Http::get("https://api.telegram.org/bot{$token}/getFile", [
            'file_id' => $fileId,
        ]);

        $filePath = $response->json('result.file_path');
        if (!$filePath) {
            return null;
        }

        return "https://api.telegram.org/file/bot{$token}/{$filePath}";
    }

    /**
     * Скачать файл из Telegram и вернуть его содержимое (binary)
     */
    public function downloadFile(string $token, string $fileId): ?string
    {
        $url = $this->getFileUrl($token, $fileId);
        if (!$url) {
            return null;
        }

        $response = Http::timeout(30)->get($url);
        if ($response->failed()) {
            return null;
        }

        return $response->body();
    }

    /**
     * Получить информацию о боте (username и т.д.), кэшируется на 24ч
     */
    public function getMe(string $token): ?array
    {
        $cacheKey = 'telegram_me_' . md5($token);
        return \Illuminate\Support\Facades\Cache::remember($cacheKey, 86400, function () use ($token) {
            $response = Http::get("https://api.telegram.org/bot{$token}/getMe");
            return $response->json('result');
        });
    }

    /**
     * Отправить голосовое сообщение (OGG OPUS)
     */
    public function sendVoice(string $token, int|string $chatId, string $filePath): void
    {
        Http::attach('voice', file_get_contents($filePath), 'voice.ogg')
            ->post("https://api.telegram.org/bot{$token}/sendVoice", [
                'chat_id' => $chatId,
            ]);
    }
}
