<?php

namespace App\Services;

use App\Models\Bot;
use Illuminate\Support\Facades\Log;

class MailService
{
    /**
     * Получить определения инструментов почты для Anthropic tool_use
     */
    public function getTools(Bot $bot): array
    {
        $provider = $bot->mail_provider ?: 'почта';
        $email = $bot->mail_email ?: '';

        return [
            [
                'name'         => 'list_emails',
                'description'  => "Получить список последних писем из почтового ящика {$email} ({$provider}). Возвращает тему, отправителя, дату и краткое превью.",
                'input_schema' => [
                    'type'       => 'object',
                    'required'   => [],
                    'properties' => [
                        'folder' => [
                            'type'        => 'string',
                            'description' => 'Папка: INBOX (входящие, по умолчанию), Sent (отправленные), Drafts (черновики)',
                            'enum'        => ['INBOX', 'Sent', 'Drafts'],
                        ],
                        'count' => [
                            'type'        => 'integer',
                            'description' => 'Количество писем (по умолчанию 10, максимум 20)',
                        ],
                        'search' => [
                            'type'        => 'string',
                            'description' => 'Поиск по теме или отправителю (необязательно)',
                        ],
                    ],
                ],
            ],
            [
                'name'         => 'read_email',
                'description'  => "Прочитать полное содержимое письма по его номеру (uid) из почтового ящика {$email}.",
                'input_schema' => [
                    'type'       => 'object',
                    'required'   => ['uid'],
                    'properties' => [
                        'uid' => [
                            'type'        => 'integer',
                            'description' => 'UID письма (получается из list_emails)',
                        ],
                        'folder' => [
                            'type'        => 'string',
                            'description' => 'Папка (по умолчанию INBOX)',
                        ],
                    ],
                ],
            ],
            [
                'name'         => 'send_email',
                'description'  => "Отправить email от имени {$email} через {$provider}. Используй для отправки писем по просьбе пользователя.",
                'input_schema' => [
                    'type'       => 'object',
                    'required'   => ['to', 'subject', 'body'],
                    'properties' => [
                        'to' => [
                            'type'        => 'string',
                            'description' => 'Email получателя',
                        ],
                        'subject' => [
                            'type'        => 'string',
                            'description' => 'Тема письма',
                        ],
                        'body' => [
                            'type'        => 'string',
                            'description' => 'Текст письма (plain text)',
                        ],
                    ],
                ],
            ],
        ];
    }

    /**
     * Выполнить почтовый инструмент
     */
    public function executeTool(Bot $bot, string $name, array $input): string
    {
        if (!$bot->mail_email || !$bot->mail_password) {
            return 'Ошибка: почта не подключена. Попросите пользователя подключить почту в настройках бота.';
        }

        return match ($name) {
            'list_emails' => $this->listEmails($bot, $input),
            'read_email'  => $this->readEmail($bot, $input),
            'send_email'  => $this->sendEmail($bot, $input),
            default       => "Неизвестный почтовый инструмент: {$name}",
        };
    }

    // ── IMAP конфигурация ──────────────────────────────────────────────

    private function getImapConfig(string $provider): array
    {
        return match ($provider) {
            'yandex' => ['host' => 'imap.yandex.ru', 'port' => 993, 'enc' => 'ssl', 'smtp_host' => 'smtp.yandex.ru', 'smtp_port' => 465],
            'mail.ru' => ['host' => 'imap.mail.ru', 'port' => 993, 'enc' => 'ssl', 'smtp_host' => 'smtp.mail.ru', 'smtp_port' => 465],
            'gmail' => ['host' => 'imap.gmail.com', 'port' => 993, 'enc' => 'ssl', 'smtp_host' => 'smtp.gmail.com', 'smtp_port' => 465],
            default => throw new \Exception("Неподдерживаемый провайдер: {$provider}"),
        };
    }

    private function openImap(Bot $bot, string $folder = 'INBOX')
    {
        $config = $this->getImapConfig($bot->mail_provider);
        $mailbox = "{{$config['host']}:{$config['port']}/imap/{$config['enc']}}{$folder}";

        $connection = @imap_open($mailbox, $bot->mail_email, $bot->mail_password, 0, 1, ['DISABLE_AUTHENTICATOR' => 'GSSAPI']);

        if (!$connection) {
            $errors = imap_errors();
            $err = $errors ? end($errors) : 'Unknown error';
            throw new \Exception("Не удалось подключиться к почте: {$err}");
        }

        return $connection;
    }

    // ── Список писем ───────────────────────────────────────────────────

    private function listEmails(Bot $bot, array $input): string
    {
        $folder = $input['folder'] ?? 'INBOX';
        $count = min(max((int) ($input['count'] ?? 10), 1), 20);
        $search = $input['search'] ?? '';

        try {
            $imap = $this->openImap($bot, $folder);

            if ($search) {
                // Поиск по теме или отправителю
                $ids = imap_search($imap, 'OR SUBJECT "' . addcslashes($search, '"\\') . '" FROM "' . addcslashes($search, '"\\') . '"', SE_UID, 'UTF-8');
            } else {
                $ids = imap_search($imap, 'ALL', SE_UID);
            }

            if (!$ids) {
                imap_close($imap);
                return $search
                    ? "По запросу \"{$search}\" писем не найдено в папке {$folder}."
                    : "Папка {$folder} пуста.";
            }

            // Берём последние N писем
            $ids = array_reverse($ids);
            $ids = array_slice($ids, 0, $count);

            $result = "Последние письма в папке {$folder}" . ($search ? " (поиск: \"{$search}\")" : '') . ":\n\n";

            foreach ($ids as $uid) {
                $overview = imap_fetch_overview($imap, (string) $uid, FT_UID);
                if (empty($overview)) continue;

                $msg = $overview[0];
                $subject = $this->decodeMimeStr($msg->subject ?? '(без темы)');
                $from = $this->decodeMimeStr($msg->from ?? 'неизвестен');
                $date = $msg->date ?? '';
                $seen = ($msg->seen ?? 0) ? '' : ' [НОВОЕ]';

                $result .= "#{$uid}{$seen}\n";
                $result .= "  От: {$from}\n";
                $result .= "  Тема: {$subject}\n";
                $result .= "  Дата: {$date}\n\n";
            }

            imap_close($imap);
            return $result;

        } catch (\Exception $e) {
            Log::error('Mail list error', ['bot_id' => $bot->id, 'error' => $e->getMessage()]);
            return 'Ошибка получения списка писем: ' . $e->getMessage();
        }
    }

    // ── Чтение письма ──────────────────────────────────────────────────

    private function readEmail(Bot $bot, array $input): string
    {
        $uid = (int) ($input['uid'] ?? 0);
        $folder = $input['folder'] ?? 'INBOX';

        if (!$uid) {
            return 'Ошибка: не указан UID письма.';
        }

        try {
            $imap = $this->openImap($bot, $folder);

            $overview = imap_fetch_overview($imap, (string) $uid, FT_UID);
            if (empty($overview)) {
                imap_close($imap);
                return "Письмо #{$uid} не найдено.";
            }

            $msg = $overview[0];
            $subject = $this->decodeMimeStr($msg->subject ?? '(без темы)');
            $from = $this->decodeMimeStr($msg->from ?? 'неизвестен');
            $to = $this->decodeMimeStr($msg->to ?? '');
            $date = $msg->date ?? '';

            // Получаем тело письма
            $body = $this->getEmailBody($imap, $uid);

            imap_close($imap);

            $result = "Письмо #{$uid}\n";
            $result .= "От: {$from}\n";
            $result .= "Кому: {$to}\n";
            $result .= "Тема: {$subject}\n";
            $result .= "Дата: {$date}\n";
            $result .= "───────────────\n";
            $result .= mb_substr($body, 0, 10000);

            if (mb_strlen($body) > 10000) {
                $result .= "\n\n[...текст обрезан, показаны первые 10000 символов]";
            }

            return $result;

        } catch (\Exception $e) {
            Log::error('Mail read error', ['bot_id' => $bot->id, 'uid' => $uid, 'error' => $e->getMessage()]);
            return 'Ошибка чтения письма: ' . $e->getMessage();
        }
    }

    // ── Отправка письма через SMTP ─────────────────────────────────────

    private function sendEmail(Bot $bot, array $input): string
    {
        $to = $input['to'] ?? '';
        $subject = $input['subject'] ?? '';
        $body = $input['body'] ?? '';

        if (!$to || !$subject || !$body) {
            return 'Ошибка: необходимо указать получателя (to), тему (subject) и текст (body).';
        }

        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
            return "Ошибка: некорректный email получателя: {$to}";
        }

        try {
            $config = $this->getImapConfig($bot->mail_provider);

            $transport = new \Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport(
                $config['smtp_host'],
                $config['smtp_port'],
                true // SSL
            );
            $transport->setUsername($bot->mail_email);
            $transport->setPassword($bot->mail_password);

            $email = (new \Symfony\Component\Mime\Email())
                ->from($bot->mail_email)
                ->to($to)
                ->subject($subject)
                ->text($body);

            $mailer = new \Symfony\Component\Mailer\Mailer($transport);
            $mailer->send($email);

            Log::info('Mail sent', ['bot_id' => $bot->id, 'to' => $to, 'subject' => $subject]);

            return "Письмо успешно отправлено на {$to} с темой \"{$subject}\".";

        } catch (\Exception $e) {
            Log::error('Mail send error', ['bot_id' => $bot->id, 'to' => $to, 'error' => $e->getMessage()]);
            return 'Ошибка отправки письма: ' . $e->getMessage();
        }
    }

    // ── Вспомогательные методы ──────────────────────────────────────────

    /**
     * Получить текстовое тело письма (prefer plain text, fallback to HTML stripped)
     */
    private function getEmailBody($imap, int $uid): string
    {
        $structure = imap_fetchstructure($imap, $uid, FT_UID);

        if (!$structure) {
            return '(не удалось прочитать тело письма)';
        }

        // Simple message (not multipart)
        if (empty($structure->parts)) {
            $body = imap_fetchbody($imap, $uid, '1', FT_UID);
            return $this->decodeBody($body, $structure->encoding ?? 0, $structure->parameters ?? []);
        }

        // Multipart — ищем text/plain, потом text/html
        $plainBody = '';
        $htmlBody = '';

        foreach ($structure->parts as $i => $part) {
            $partNum = (string) ($i + 1);

            if ($part->type === 0) { // TEXT
                $subtype = strtolower($part->subtype ?? 'plain');
                $raw = imap_fetchbody($imap, $uid, $partNum, FT_UID);
                $decoded = $this->decodeBody($raw, $part->encoding ?? 0, $part->parameters ?? []);

                if ($subtype === 'plain') {
                    $plainBody = $decoded;
                } elseif ($subtype === 'html') {
                    $htmlBody = $decoded;
                }
            }

            // Check nested multipart/alternative
            if ($part->type === 1 && !empty($part->parts)) {
                foreach ($part->parts as $j => $subpart) {
                    $subPartNum = ($i + 1) . '.' . ($j + 1);
                    if ($subpart->type === 0) {
                        $subtype = strtolower($subpart->subtype ?? 'plain');
                        $raw = imap_fetchbody($imap, $uid, $subPartNum, FT_UID);
                        $decoded = $this->decodeBody($raw, $subpart->encoding ?? 0, $subpart->parameters ?? []);

                        if ($subtype === 'plain' && !$plainBody) {
                            $plainBody = $decoded;
                        } elseif ($subtype === 'html' && !$htmlBody) {
                            $htmlBody = $decoded;
                        }
                    }
                }
            }
        }

        if ($plainBody) {
            return trim($plainBody);
        }

        if ($htmlBody) {
            // Strip HTML tags, decode entities
            $text = html_entity_decode(strip_tags(str_replace(['<br>', '<br/>', '<br />', '</p>', '</div>'], "\n", $htmlBody)), ENT_QUOTES, 'UTF-8');
            return trim(preg_replace('/\n{3,}/', "\n\n", $text));
        }

        return '(письмо не содержит текста)';
    }

    /**
     * Декодировать тело письма из transfer encoding
     */
    private function decodeBody(string $body, int $encoding, array $params = []): string
    {
        $decoded = match ($encoding) {
            3 => base64_decode($body),          // BASE64
            4 => quoted_printable_decode($body), // QUOTED-PRINTABLE
            default => $body,
        };

        // Определяем charset
        $charset = 'UTF-8';
        foreach ($params as $param) {
            if (strtolower($param->attribute) === 'charset') {
                $charset = strtoupper($param->value);
                break;
            }
        }

        if ($charset && $charset !== 'UTF-8' && $charset !== 'UTF8') {
            $converted = @iconv($charset, 'UTF-8//IGNORE', $decoded);
            if ($converted !== false) {
                $decoded = $converted;
            }
        }

        return $decoded;
    }

    /**
     * Декодировать MIME-encoded строку (тема, отправитель и т.д.)
     */
    private function decodeMimeStr(string $str): string
    {
        $elements = imap_mime_header_decode($str);
        $result = '';
        foreach ($elements as $el) {
            $charset = $el->charset ?? 'default';
            $text = $el->text ?? '';
            if ($charset !== 'default' && strtoupper($charset) !== 'UTF-8' && strtoupper($charset) !== 'UTF8') {
                $converted = @iconv($charset, 'UTF-8//IGNORE', $text);
                $result .= ($converted !== false) ? $converted : $text;
            } else {
                $result .= $text;
            }
        }
        return $result ?: $str;
    }
}
