<?php
namespace App\Services;

use App\Models\Bot;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class GoogleService
{
    private string $clientId;
    private string $clientSecret;
    private string $redirectUri;

    public function __construct()
    {
        $this->clientId     = config('services.google.client_id', '');
        $this->clientSecret = config('services.google.client_secret', '');
        $this->redirectUri  = config('services.google.redirect', '');
    }

    // ── OAuth ─────────────────────────────────────────────────────────────
    public function getOAuthUrl(int $botId): string
    {
        $scopes = implode(' ', [
            'https://www.googleapis.com/auth/userinfo.email',
            'https://www.googleapis.com/auth/calendar',
            'https://www.googleapis.com/auth/drive',
            'https://www.googleapis.com/auth/documents',
            'https://www.googleapis.com/auth/spreadsheets',
            'https://www.googleapis.com/auth/tasks',
            'https://www.googleapis.com/auth/gmail.modify',
        ]);
        $params = http_build_query([
            'client_id'     => $this->clientId,
            'redirect_uri'  => $this->redirectUri,
            'response_type' => 'code',
            'scope'         => $scopes,
            'access_type'   => 'offline',
            'prompt'        => 'consent',
            'state'         => 'bot_' . $botId,
        ]);
        return "https://accounts.google.com/o/oauth2/v2/auth?{$params}";
    }

    public function exchangeCode(Bot $bot, string $code): void
    {
        $r = Http::post('https://oauth2.googleapis.com/token', [
            'code'          => $code,
            'client_id'     => $this->clientId,
            'client_secret' => $this->clientSecret,
            'redirect_uri'  => $this->redirectUri,
            'grant_type'    => 'authorization_code',
        ]);
        if (!$r->ok()) throw new \Exception('Google token exchange failed: ' . $r->body());
        $data  = $r->json();
        $email = $this->getUserEmail($data['access_token']);
        $bot->update([
            'google_access_token'     => $data['access_token'],
            'google_refresh_token'    => $data['refresh_token'] ?? $bot->google_refresh_token,
            'google_token_expires_at' => now()->addSeconds(($data['expires_in'] ?? 3600) - 60),
            'google_email'            => $email,
        ]);
    }

    public function refreshToken(Bot $bot): void
    {
        if (!$bot->google_refresh_token) throw new \Exception('No refresh token');
        $r = Http::post('https://oauth2.googleapis.com/token', [
            'refresh_token' => $bot->google_refresh_token,
            'client_id'     => $this->clientId,
            'client_secret' => $this->clientSecret,
            'grant_type'    => 'refresh_token',
        ]);
        if (!$r->ok()) throw new \Exception('Google token refresh failed: ' . $r->body());
        $data = $r->json();
        $bot->update([
            'google_access_token'     => $data['access_token'],
            'google_token_expires_at' => now()->addSeconds(($data['expires_in'] ?? 3600) - 60),
        ]);
    }

    public function ensureValidToken(Bot $bot): string
    {
        if (!$bot->google_access_token) throw new \Exception('Google не подключён');
        if ($bot->google_token_expires_at && now()->isAfter($bot->google_token_expires_at)) {
            $this->refreshToken($bot);
            $bot->refresh();
        }
        return $bot->google_access_token;
    }

    private function getUserEmail(string $token): string
    {
        return Http::withToken($token)->get('https://www.googleapis.com/oauth2/v2/userinfo')->json('email', '');
    }

    // ── Calendar ──────────────────────────────────────────────────────────
    public function listCalendarEvents(Bot $bot, string $query = '', int $max = 5): array
    {
        $token  = $this->ensureValidToken($bot);
        $params = ['maxResults' => $max, 'orderBy' => 'startTime', 'singleEvents' => 'true', 'timeMin' => now()->toRfc3339String()];
        if ($query) $params['q'] = $query;
        return Http::withToken($token)->get('https://www.googleapis.com/calendar/v3/calendars/primary/events', $params)->json('items', []);
    }

    public function createCalendarEvent(Bot $bot, string $title, string $start, int $durationMin = 60, string $desc = ''): array
    {
        $token   = $this->ensureValidToken($bot);
        $startDt = new \DateTime($start, new \DateTimeZone("Europe/Moscow"));
        $endDt   = (clone $startDt)->modify("+{$durationMin} minutes");
        return Http::withToken($token)->post('https://www.googleapis.com/calendar/v3/calendars/primary/events', [
            'summary'     => $title,
            'description' => $desc,
            'start'       => ['dateTime' => $startDt->format('c'), 'timeZone' => 'Europe/Moscow'],
            'end'         => ['dateTime' => $endDt->format('c'),   'timeZone' => 'Europe/Moscow'],
        ])->json();
    }

    public function deleteCalendarEvent(Bot $bot, string $eventId): bool
    {
        $token = $this->ensureValidToken($bot);
        return Http::withToken($token)->delete("https://www.googleapis.com/calendar/v3/calendars/primary/events/{$eventId}")->status() === 204;
    }

    // ── Tasks ─────────────────────────────────────────────────────────────
    public function listTasks(Bot $bot, int $max = 20): array
    {
        $token = $this->ensureValidToken($bot);
        return Http::withToken($token)->get('https://www.googleapis.com/tasks/v1/lists/@default/tasks', [
            'showCompleted' => 'false', 'maxResults' => $max,
        ])->json('items', []);
    }

    public function createTask(Bot $bot, string $title, string $notes = '', string $due = ''): array
    {
        $token = $this->ensureValidToken($bot);
        $data  = ['title' => $title];
        if ($notes) $data['notes'] = $notes;
        if ($due) {
            // Google Tasks хранит только дату (без времени).
            // Извлекаем дату в московском часовом поясе и отправляем как UTC-полночь,
            // чтобы избежать сдвига на предыдущий день из-за +03:00 → UTC.
            $dt = new \DateTime($due, new \DateTimeZone('Europe/Moscow'));
            $data['due'] = $dt->format('Y-m-d') . 'T00:00:00.000Z';
        }
        return Http::withToken($token)->post('https://www.googleapis.com/tasks/v1/lists/@default/tasks', $data)->json();
    }

    public function completeTask(Bot $bot, string $taskId): bool
    {
        $token = $this->ensureValidToken($bot);
        return Http::withToken($token)->patch("https://www.googleapis.com/tasks/v1/lists/@default/tasks/{$taskId}", ['status' => 'completed'])->ok();
    }

    public function deleteTask(Bot $bot, string $taskId): bool
    {
        $token = $this->ensureValidToken($bot);
        return Http::withToken($token)->delete("https://www.googleapis.com/tasks/v1/lists/@default/tasks/{$taskId}")->successful();
    }

    // ── Sheets ────────────────────────────────────────────────────────────
    public function createSheet(Bot $bot, string $title, array $headers = [], array $data = []): array
    {
        $token = $this->ensureValidToken($bot);
        $r = Http::withToken($token)->post('https://sheets.googleapis.com/v4/spreadsheets', [
            'properties' => ['title' => $title],
        ]);
        if (!$r->ok()) throw new \Exception('Ошибка создания таблицы: ' . $r->status());
        $sheet = $r->json();

        // Заполняем таблицу начальными данными если переданы
        $spreadsheetId = $sheet['spreadsheetId'] ?? null;
        if ($spreadsheetId && (!empty($headers) || !empty($data))) {
            $rows = [];
            if (!empty($headers)) $rows[] = $headers;
            foreach ($data as $row) {
                $rows[] = is_array($row) ? $row : [$row];
            }
            if (!empty($rows)) {
                Http::withToken($token)->put(
                    "https://sheets.googleapis.com/v4/spreadsheets/{$spreadsheetId}/values/A1?valueInputOption=USER_ENTERED",
                    ['values' => $rows]
                );
            }
        }

        return $sheet;
    }

    public function readSheet(Bot $bot, string $spreadsheetId, string $range = 'A1:Z100'): array
    {
        $token = $this->ensureValidToken($bot);
        return Http::withToken($token)->get("https://sheets.googleapis.com/v4/spreadsheets/{$spreadsheetId}/values/{$range}")->json('values', []);
    }

    public function appendSheetRow(Bot $bot, string $spreadsheetId, array $values, string $range = 'A1'): bool
    {
        $token = $this->ensureValidToken($bot);
        return Http::withToken($token)
            ->post("https://sheets.googleapis.com/v4/spreadsheets/{$spreadsheetId}/values/{$range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS", [
                'values' => [$values],
            ])->ok();
    }

    // ── Drive / Docs ──────────────────────────────────────────────────────
    public function listDriveFiles(Bot $bot, string $query = '', int $max = 10): array
    {
        $token  = $this->ensureValidToken($bot);
        $params = ['pageSize' => $max, 'fields' => 'files(id,name,mimeType,modifiedTime)'];
        if ($query) $params['q'] = $query;
        return Http::withToken($token)->get('https://www.googleapis.com/drive/v3/files', $params)->json('files', []);
    }

    public function createGoogleDoc(Bot $bot, string $title, string $content = ''): array
    {
        $token = $this->ensureValidToken($bot);
        $r     = Http::withToken($token)->post('https://docs.googleapis.com/v1/documents', ['title' => $title]);
        if (!$r->ok()) return ['error' => $r->body()];
        $docId = $r->json('documentId');
        if ($content) {
            Http::withToken($token)->post("https://docs.googleapis.com/v1/documents/{$docId}:batchUpdate", [
                'requests' => [['insertText' => ['location' => ['index' => 1], 'text' => $content]]]
            ]);
        }
        return ['documentId' => $docId, 'title' => $title, 'url' => "https://docs.google.com/document/d/{$docId}"];
    }


    public function readGoogleDoc(Bot $bot, string $documentId): string
    {
        $token = $this->ensureValidToken($bot);
        $r = Http::withToken($token)->get("https://docs.googleapis.com/v1/documents/{$documentId}");
        if (!$r->ok()) return "Ошибка чтения документа: " . $r->status();
        $doc = $r->json();
        $text = "";
        foreach ($doc["body"]["content"] ?? [] as $el) {
            foreach ($el["paragraph"]["elements"] ?? [] as $e) {
                $text .= $e["textRun"]["content"] ?? "";
            }
        }
        return trim($text) ?: "Документ пуст";
    }

    public function readSheetFormatted(Bot $bot, string $spreadsheetId, string $range = "A1:Z100"): string
    {
        $rows = $this->readSheet($bot, $spreadsheetId, $range);
        if (empty($rows)) return "Таблица пуста";
        $lines = [];
        foreach ($rows as $i => $row) {
            $lines[] = ($i === 0 ? "Заголовки: " : "Строка {$i}: ") . implode(" | ", $row);
        }
        return implode("\n", $lines);
    }

    // ── Gmail ─────────────────────────────────────────────────────────────
    public function listEmails(Bot $bot, string $query = '', int $max = 10): array
    {
        $token  = $this->ensureValidToken($bot);
        $params = ['maxResults' => $max];
        if ($query) $params['q'] = $query;
        $r = Http::withToken($token)->get('https://gmail.googleapis.com/gmail/v1/users/me/messages', $params);
        $messages = $r->json('messages', []);
        $result = [];
        foreach (array_slice($messages, 0, $max) as $msg) {
            $detail = Http::withToken($token)->get("https://gmail.googleapis.com/gmail/v1/users/me/messages/{$msg['id']}", ['format' => 'metadata', 'metadataHeaders' => ['From','To','Subject','Date']]);
            $headers = collect($detail->json('payload.headers', []))->keyBy('name');
            $result[] = [
                'id'      => $msg['id'],
                'from'    => $headers->get('From')['value'] ?? '',
                'to'      => $headers->get('To')['value'] ?? '',
                'subject' => $headers->get('Subject')['value'] ?? '(без темы)',
                'date'    => $headers->get('Date')['value'] ?? '',
                'snippet' => $detail->json('snippet', ''),
            ];
        }
        return $result;
    }

    public function readEmail(Bot $bot, string $messageId): array
    {
        $token = $this->ensureValidToken($bot);
        $r = Http::withToken($token)->get("https://gmail.googleapis.com/gmail/v1/users/me/messages/{$messageId}", ['format' => 'full']);
        if (!$r->ok()) throw new \Exception('Gmail read error: ' . $r->body());
        $data = $r->json();
        $headers = collect($data['payload']['headers'] ?? [])->keyBy('name');
        $body = $this->extractEmailBody($data['payload'] ?? []);
        return [
            'id'      => $messageId,
            'from'    => $headers->get('From')['value'] ?? '',
            'to'      => $headers->get('To')['value'] ?? '',
            'subject' => $headers->get('Subject')['value'] ?? '',
            'date'    => $headers->get('Date')['value'] ?? '',
            'body'    => $body,
        ];
    }

    private function extractEmailBody(array $payload): string
    {
        if (!empty($payload['body']['data'])) {
            return base64_decode(strtr($payload['body']['data'], '-_', '+/'));
        }
        foreach ($payload['parts'] ?? [] as $part) {
            if ($part['mimeType'] === 'text/plain' && !empty($part['body']['data'])) {
                return base64_decode(strtr($part['body']['data'], '-_', '+/'));
            }
        }
        foreach ($payload['parts'] ?? [] as $part) {
            if ($part['mimeType'] === 'text/html' && !empty($part['body']['data'])) {
                return strip_tags(base64_decode(strtr($part['body']['data'], '-_', '+/')));
            }
        }
        foreach ($payload['parts'] ?? [] as $part) {
            $nested = $this->extractEmailBody($part);
            if ($nested) return $nested;
        }
        return '';
    }

    public function sendEmail(Bot $bot, string $to, string $subject, string $body): array
    {
        $token = $this->ensureValidToken($bot);
        $from  = $bot->google_email;
        $raw   = "From: {$from}\r\nTo: {$to}\r\nSubject: {$subject}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n{$body}";
        $encoded = rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
        $r = Http::withToken($token)->post('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', ['raw' => $encoded]);
        if (!$r->ok()) throw new \Exception('Gmail send error: ' . $r->body());
        return $r->json();
    }

    // ── Tools для LLM ─────────────────────────────────────────────────────
    public function getTools(Bot $bot): array
    {
        $tools = [];
        if ($bot->google_calendar_enabled && $bot->google_access_token) {
            $tools[] = ['name' => 'list_calendar_events', 'description' => 'Показать предстоящие события в Google Calendar',
                'input_schema' => ['type' => 'object', 'properties' => [
                    'query'       => ['type' => 'string', 'description' => 'Поиск по названию'],
                    'max_results' => ['type' => 'integer', 'description' => 'Максимум событий'],
                ]]];
            $tools[] = ['name' => 'create_calendar_event', 'description' => 'Создать событие в Google Calendar',
                'input_schema' => ['type' => 'object', 'required' => ['title','start'], 'properties' => [
                    'title'        => ['type' => 'string'],
                    'start'        => ['type' => 'string', 'description' => 'Дата/время ISO или "2026-03-15 14:00"'],
                    'duration_min' => ['type' => 'integer', 'description' => 'Длительность в минутах'],
                    'description'  => ['type' => 'string'],
                ]]];
            $tools[] = ['name' => 'delete_calendar_event', 'description' => 'Удалить событие из Google Calendar по ID',
                'input_schema' => ['type' => 'object', 'required' => ['event_id'], 'properties' => [
                    'event_id' => ['type' => 'string'],
                ]]];
        }
        if ($bot->google_tasks_enabled && $bot->google_access_token) {
            $tools[] = ['name' => 'list_tasks', 'description' => 'Показать текущие задачи из Google Tasks',
                'input_schema' => ['type' => 'object', 'properties' => (object)[]]];
            $tools[] = ['name' => 'create_task', 'description' => 'Создать задачу в Google Tasks',
                'input_schema' => ['type' => 'object', 'required' => ['title'], 'properties' => [
                    'title' => ['type' => 'string'],
                    'notes' => ['type' => 'string'],
                    'due'   => ['type' => 'string', 'description' => 'Срок (ISO дата)'],
                ]]];
            $tools[] = ['name' => 'complete_task', 'description' => 'Отметить задачу выполненной',
                'input_schema' => ['type' => 'object', 'required' => ['task_id'], 'properties' => [
                    'task_id' => ['type' => 'string'],
                ]]];
            $tools[] = ['name' => 'delete_task', 'description' => 'Удалить задачу из Google Tasks навсегда (используй для удаления по просьбе пользователя)',
                'input_schema' => ['type' => 'object', 'required' => ['task_id'], 'properties' => [
                    'task_id' => ['type' => 'string', 'description' => 'ID задачи из list_tasks'],
                ]]];
        }
        if ($bot->google_sheets_enabled && $bot->google_access_token) {
            $tools[] = ['name' => 'create_sheet', 'description' => 'Создать новую Google Таблицу. Можно сразу передать заголовки столбцов и данные строк.',
            'input_schema' => ['type' => 'object', 'required' => ['title'], 'properties' => [
                'title'   => ['type' => 'string', 'description' => 'Название таблицы'],
                'headers' => ['type' => 'array', 'items' => ['type' => 'string'], 'description' => 'Заголовки столбцов (первая строка), например: ["Имя", "Фамилия", "Заметки"]'],
                'data'    => ['type' => 'array', 'items' => ['type' => 'array', 'items' => ['type' => 'string']], 'description' => 'Строки данных (двумерный массив), например: [["Иван", "Иванов", "Заметка"], ["Пётр", "Петров", ""]]'],
            ]]];
        $tools[] = ['name' => 'read_sheet', 'description' => 'Прочитать данные из Google Таблицы',
                'input_schema' => ['type' => 'object', 'required' => ['spreadsheet_id'], 'properties' => [
                    'spreadsheet_id' => ['type' => 'string', 'description' => 'ID таблицы из URL'],
                    'range'          => ['type' => 'string', 'description' => 'Диапазон ячеек, например A1:D20'],
                ]]];
            $tools[] = ['name' => 'append_sheet_row', 'description' => 'Добавить строку в Google Таблицу',
                'input_schema' => ['type' => 'object', 'required' => ['spreadsheet_id','values'], 'properties' => [
                    'spreadsheet_id' => ['type' => 'string'],
                    'values'         => ['type' => 'array', 'items' => ['type' => 'string'], 'description' => 'Значения для строки'],
                ]]];
        }
        if ($bot->google_docs_enabled && $bot->google_access_token) {
            $tools[] = ['name' => 'create_google_doc', 'description' => 'Создать Google Документ',
                'input_schema' => ['type' => 'object', 'required' => ['title'], 'properties' => [
                    'title'   => ['type' => 'string'],
                    'content' => ['type' => 'string', 'description' => 'Начальное содержимое'],
                ]]];
        $tools[] = ['name' => 'read_google_doc', 'description' => 'Прочитать содержимое Google Документа по ID',
            'input_schema' => ['type' => 'object', 'required' => ['document_id'], 'properties' => [
                'document_id' => ['type' => 'string', 'description' => 'ID документа из URL (часть после /d/)'],
            ]]];
        }
        if ($bot->google_drive_enabled && $bot->google_access_token) {
            $tools[] = ['name' => 'list_drive_files', 'description' => 'Показать файлы на Google Диске',
                'input_schema' => ['type' => 'object', 'properties' => [
                    'query'       => ['type' => 'string'],
                    'max_results' => ['type' => 'integer'],
                ]]];
        }
        if ($bot->google_gmail_enabled && $bot->google_access_token) {
            $tools[] = ['name' => 'list_emails', 'description' => 'Поиск и список писем в Gmail',
                'input_schema' => ['type' => 'object', 'properties' => [
                    'query'       => ['type' => 'string', 'description' => 'Поисковый запрос (Gmail search syntax)'],
                    'max_results' => ['type' => 'integer', 'description' => 'Максимум писем (по умолчанию 10)'],
                ]]];
            $tools[] = ['name' => 'read_email', 'description' => 'Прочитать конкретное письмо по ID',
                'input_schema' => ['type' => 'object', 'required' => ['message_id'], 'properties' => [
                    'message_id' => ['type' => 'string', 'description' => 'ID письма из list_emails'],
                ]]];
            $tools[] = ['name' => 'send_email', 'description' => 'Отправить email от имени подключённого Google аккаунта',
                'input_schema' => ['type' => 'object', 'required' => ['to','subject','body'], 'properties' => [
                    'to'      => ['type' => 'string', 'description' => 'Email получателя'],
                    'subject' => ['type' => 'string', 'description' => 'Тема письма'],
                    'body'    => ['type' => 'string', 'description' => 'Текст письма'],
                ]]];
        }
        return $tools;
    }

    public function executeTool(Bot $bot, string $name, array $input): string
    {
        try {
            return match ($name) {
                'list_calendar_events'  => $this->fmtEvents($this->listCalendarEvents($bot, $input['query'] ?? '', $input['max_results'] ?? 5)),
                'create_calendar_event' => $this->fmtCreatedEvent($this->createCalendarEvent($bot, $input['title'], $input['start'], $input['duration_min'] ?? 60, $input['description'] ?? '')),
                'delete_calendar_event' => $this->deleteCalendarEvent($bot, $input['event_id']) ? 'Событие удалено.' : 'Ошибка удаления.',
                'list_tasks'            => $this->fmtTasks($this->listTasks($bot)),
                'create_task'           => $this->fmtCreatedTask($this->createTask($bot, $input['title'], $input['notes'] ?? '', $input['due'] ?? '')),
                'complete_task'         => $this->completeTask($bot, $input['task_id']) ? 'Задача выполнена.' : 'Ошибка.',
                'delete_task'           => $this->deleteTask($bot, $input['task_id']) ? 'Задача удалена.' : 'Ошибка удаления.',
                'create_sheet'          => $this->fmtCreatedSheet($this->createSheet($bot, $input['title'], $input['headers'] ?? [], $input['data'] ?? [])),
            'read_sheet'            => $this->fmtSheet($this->readSheet($bot, $input['spreadsheet_id'], $input['range'] ?? 'A1:Z100')),
                'append_sheet_row'      => $this->appendSheetRow($bot, $input['spreadsheet_id'], $input['values']) ? 'Строка добавлена.' : 'Ошибка.',
                'create_google_doc'     => $this->fmtDoc($this->createGoogleDoc($bot, $input['title'], $input['content'] ?? '')),
                'read_google_doc'      => $this->readGoogleDoc($bot, $input['document_id']),
                'list_drive_files'      => $this->fmtFiles($this->listDriveFiles($bot, $input['query'] ?? '', $input['max_results'] ?? 10)),
                'list_emails'           => $this->fmtEmails($this->listEmails($bot, $input['query'] ?? '', $input['max_results'] ?? 10)),
                'read_email'            => $this->fmtEmail($this->readEmail($bot, $input['message_id'])),
                'send_email'            => $this->fmtSentEmail($this->sendEmail($bot, $input['to'], $input['subject'], $input['body'])),
                default => "Неизвестный инструмент: {$name}",
            };
        } catch (\Exception $e) {
            Log::error("Google tool [{$name}]", ['e' => $e->getMessage()]);
            return "Ошибка {$name}: " . $e->getMessage();
        }
    }

    // ── Format helpers ────────────────────────────────────────────────────
    private function fmtEvents(array $items): string
    {
        if (empty($items)) return 'Предстоящих событий нет.';
        $lines = ['Предстоящие события:'];
        foreach ($items as $e) {
            $s = $e['start']['dateTime'] ?? $e['start']['date'] ?? '';
            if ($s) $s = (new \DateTime($s))->format('d.m.Y H:i');
            $lines[] = "• {$e['summary']} — {$s} [ID: {$e['id']}]";
        }
        return implode("\n", $lines);
    }

    private function fmtCreatedEvent(array $e): string
    {
        if (!isset($e['id'])) return 'Ошибка создания: ' . json_encode($e);
        $s = isset($e['start']['dateTime']) ? (new \DateTime($e['start']['dateTime']))->format('d.m.Y H:i') : '';
        return "Событие «{$e['summary']}» создано на {$s}.";
    }

    private function fmtTasks(array $items): string
    {
        if (empty($items)) return 'Список задач пуст.';
        $lines = ['Задачи:'];
        foreach ($items as $t) {
            $due = isset($t['due']) ? ' (до ' . (new \DateTime($t['due']))->format('d.m.Y') . ')' : '';
            $lines[] = "• {$t['title']}{$due} [ID: {$t['id']}]";
        }
        return implode("\n", $lines);
    }

    private function fmtCreatedTask(array $t): string
    {
        if (!isset($t['id'])) return 'Ошибка создания задачи.';
        $due = isset($t['due']) ? ' на ' . (new \DateTime($t['due']))->format('d.m.Y') : '';
        return "Задача «{$t['title']}» создана{$due}.";
    }

    private function fmtCreatedSheet(array $sheet): string
    {
        $url = $sheet['spreadsheetUrl'] ?? '';
        $title = $sheet['properties']['title'] ?? 'Таблица';
        return "Таблица \"{$title}\" создана.\nСсылка: {$url}";
    }

    private function fmtSheet(array $rows): string
    {
        if (empty($rows)) return 'Таблица пуста.';
        return implode("\n", array_map(fn($r) => implode(' | ', $r), $rows));
    }

    private function fmtDoc(array $d): string
    {
        return isset($d['documentId']) ? "Документ «{$d['title']}» создан: {$d['url']}" : 'Ошибка: ' . json_encode($d);
    }

    private function fmtFiles(array $files): string
    {
        if (empty($files)) return 'Файлы не найдены.';
        return implode("\n", array_map(fn($f) => "• {$f['name']} [ID: {$f['id']}]", $files));
    }

    private function fmtEmails(array $items): string
    {
        if (empty($items)) return 'Писем не найдено.';
        $lines = ['Письма:'];
        foreach ($items as $e) {
            $lines[] = "• От: {$e['from']} | Тема: {$e['subject']} | {$e['date']} [ID: {$e['id']}]";
        }
        return implode("\n", $lines);
    }

    private function fmtEmail(array $e): string
    {
        $body = mb_substr($e['body'], 0, 2000);
        return "От: {$e['from']}\nКому: {$e['to']}\nТема: {$e['subject']}\nДата: {$e['date']}\n\n{$body}";
    }

    private function fmtSentEmail(array $r): string
    {
        return isset($r['id']) ? "Письмо отправлено [ID: {$r['id']}]" : 'Ошибка отправки.';
    }
}
