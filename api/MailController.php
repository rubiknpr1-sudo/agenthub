<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Bot;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class MailController extends Controller
{
    /**
     * IMAP настройки по провайдерам
     */
    private function getImapConfig(string $provider): array
    {
        return match ($provider) {
            'yandex' => [
                'host'       => 'imap.yandex.ru',
                'port'       => 993,
                'encryption' => 'ssl',
                'smtp_host'  => 'smtp.yandex.ru',
                'smtp_port'  => 465,
            ],
            'mail.ru' => [
                'host'       => 'imap.mail.ru',
                'port'       => 993,
                'encryption' => 'ssl',
                'smtp_host'  => 'smtp.mail.ru',
                'smtp_port'  => 465,
            ],
            'gmail' => [
                'host'       => 'imap.gmail.com',
                'port'       => 993,
                'encryption' => 'ssl',
                'smtp_host'  => 'smtp.gmail.com',
                'smtp_port'  => 465,
            ],
            default => throw new \InvalidArgumentException("Неподдерживаемый провайдер: {$provider}"),
        };
    }

    /**
     * Проверка IMAP подключения
     */
    private function testImapConnection(string $provider, string $email, string $password): bool
    {
        $config = $this->getImapConfig($provider);
        $mailbox = "{{$config['host']}:{$config['port']}/imap/{$config['encryption']}}INBOX";

        $connection = @imap_open($mailbox, $email, $password, 0, 1, ['DISABLE_AUTHENTICATOR' => 'GSSAPI']);

        if ($connection) {
            imap_close($connection);
            return true;
        }

        $errors = imap_errors();
        $lastError = $errors ? end($errors) : 'Неизвестная ошибка';
        Log::warning('IMAP connection failed', [
            'provider' => $provider,
            'email'    => $email,
            'error'    => $lastError,
        ]);

        throw new \Exception($lastError);
    }

    /**
     * POST /bots/{bot}/mail/connect
     */
    public function connect(Request $request, Bot $bot)
    {
        $request->validate([
            'provider' => 'required|in:yandex,mail.ru,gmail',
            'email'    => 'required|email',
            'password' => 'required|string',
        ]);

        $provider = $request->provider;
        $email    = $request->email;
        $password = $request->password;

        try {
            $this->testImapConnection($provider, $email, $password);
        } catch (\Exception $e) {
            return response()->json([
                'error'   => 'Ошибка подключения',
                'details' => $e->getMessage(),
            ], 422);
        }

        $bot->update([
            'mail_provider'     => $provider,
            'mail_email'        => $email,
            'mail_password'     => $password,
            'mail_connected_at' => now(),
        ]);

        return response()->json([
            'connected' => true,
            'provider'  => $provider,
            'email'     => $email,
        ]);
    }

    /**
     * GET /bots/{bot}/mail/status
     */
    public function status(Bot $bot)
    {
        return response()->json([
            'connected' => (bool) $bot->mail_email,
            'provider'  => $bot->mail_provider ?? '',
            'email'     => $bot->mail_email ?? '',
        ]);
    }

    /**
     * DELETE /bots/{bot}/mail
     */
    public function disconnect(Bot $bot)
    {
        $bot->update([
            'mail_provider'     => null,
            'mail_email'        => null,
            'mail_password'     => null,
            'mail_connected_at' => null,
        ]);

        return response()->json(['disconnected' => true]);
    }
}
