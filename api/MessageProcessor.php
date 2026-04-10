<?php

namespace App\Services;

use App\Models\Bot;
use App\Models\ChatLog;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class MessageProcessor
{
    private const ACTION_TOOLS = [
        'create_task', 'complete_task', 'delete_task',
        'create_calendar_event', 'delete_calendar_event',
        'send_email',
        'create_sheet', 'append_sheet_row',
        'create_google_doc',
    ];

    public function __construct(
        private LLMService       $llm,
        private TelegramService  $telegram,
        private GoogleService    $google,
        private KnowledgeService $knowledge,
        private MailService      $mail,
        private WebSearchService $webSearch,
    ) {}

    /**
     * Единая точка входа для обработки Telegram-сообщения.
     * Используется из BotPoll (polling) и ProcessTelegramMessage (webhook Job).
     */
    public function process(Bot $bot, array $message): void
    {
        $chatId   = $message['chat']['id'];
        $userId   = $message['from']['id'] ?? $chatId;
        $username = $message['from']['username'] ?? $message['from']['first_name'] ?? 'User';

        // ── Групповой чат: проверяем, нужно ли отвечать ──────────
        $chatType  = $message['chat']['type'] ?? 'private';
        $chatTitle = $message['chat']['title'] ?? null;
        $isGroup   = in_array($chatType, ['group', 'supergroup']);

        if ($isGroup) {
            $botInfo = $this->telegram->getMe($bot->telegram_token);
            $botUsername = $botInfo['username'] ?? null;

            // Проверяем: упоминание @botname ИЛИ реплай на сообщение бота
            $isMentioned = false;
            $isReply     = false;
            $messageText = $message['text'] ?? $message['caption'] ?? '';

            if ($botUsername && stripos($messageText, '@' . $botUsername) !== false) {
                $isMentioned = true;
                // Убираем @mention из текста
                $message['text'] = trim(str_ireplace('@' . $botUsername, '', $messageText));
                if (isset($message['caption'])) {
                    $message['caption'] = trim(str_ireplace('@' . $botUsername, '', $message['caption']));
                }
            }

            if (isset($message['reply_to_message']['from']['id']) && $botInfo) {
                $isReply = ($message['reply_to_message']['from']['id'] == $botInfo['id']);
            }

            // Команды /start и /clear работают всегда в группе
            $isCommand = isset($message['text']) && str_starts_with($message['text'], '/');

            if (!$isMentioned && !$isReply && !$isCommand) {
                return; // Не для бота — игнорируем
            }
        }

        // ── Парсим сообщение ──────────────────────────────────────
        $parsed = $this->parseMessage($bot, $message);
        if (!$parsed) return;

        $text     = $parsed['text'];
        $isVoice  = $parsed['isVoice'];
        $isPhoto  = $parsed['isPhoto'];
        $fileId   = $parsed['fileId'] ?? null;

        // ── Фото без подписи → автоанализ ─────────────────────────
        if ($isPhoto && !$text) {
            $text = 'Проанализируй это изображение. Если на нём таблица — прочитай и структурируй данные. Если текст — прочитай. Если что-то другое — опиши подробно.';
        }

        // ── Скачиваем фото если нужно ─────────────────────────────
        $imageBase64 = null;
        if ($isPhoto && $fileId) {
            $this->telegram->sendTyping($bot->telegram_token, $chatId);
            $imageData = $this->telegram->downloadFile($bot->telegram_token, $fileId);
            if (!$imageData) {
                $this->telegram->sendMessage($bot->telegram_token, $chatId,
                    'Не удалось загрузить изображение. Попробуйте ещё раз.');
                return;
            }
            $imageBase64 = base64_encode($imageData);
        }

        // ── Команды ───────────────────────────────────────────────
        if ($text === '/start') {
            $this->telegram->sendMessage($bot->telegram_token, $chatId,
                "Привет! Я бот <b>{$bot->name}</b>. Чем могу помочь?\n\n/clear — очистить историю");
            return;
        }

        if ($text === '/clear') {
            Cache::forget("chat_{$bot->id}_{$userId}");
            $this->telegram->sendMessage($bot->telegram_token, $chatId, 'История очищена.');
            return;
        }

        $this->telegram->sendTyping($bot->telegram_token, $chatId);

        // ── Формируем контент для LLM ─────────────────────────────
        if ($isPhoto && $imageBase64) {
            $llmContent  = $this->buildImageContent($bot->llm_provider, $imageBase64, 'image/jpeg', $text);
            $historyText = "[Фото] {$text}";
        } elseif ($isVoice) {
            $llmContent  = "[Голосовое сообщение, распознанный текст]: {$text}";
            $historyText = $llmContent;
        } else {
            $llmContent  = $text;
            $historyText = $text;
        }

        // В группе — общая история для всей группы, в личке — для пользователя
        $cacheId  = $isGroup ? $chatId : $userId;
        $cacheKey = "chat_{$bot->id}_{$cacheId}";
        $history  = Cache::get($cacheKey, []);
        $history[] = ['role' => 'user', 'content' => $historyText];

        $messagesForLlm = array_slice($history, -40);
        if ($isPhoto && is_array($llmContent)) {
            $lastIdx = count($messagesForLlm) - 1;
            $messagesForLlm[$lastIdx]['content'] = $llmContent;
        }

        // ── Системный промпт ──────────────────────────────────────
        $systemPrompt = $this->buildSystemPrompt($bot, $isPhoto, $isVoice);

        // ── Собираем инструменты ──────────────────────────────────
        $tools = $this->buildTools($bot);

        // ── Для логов ─────────────────────────────────────────────
        $logPrefix      = $isPhoto ? "📷 " : ($isVoice ? "🎤 " : "");
        $logUserMessage = "{$logPrefix}{$text}";

        // ── Вызов LLM (с fallback) ────────────────────────────────
        try {
            $usedTools    = [];
            $inputTokens  = 0;
            $outputTokens = 0;

            if (!empty($tools)) {
                $toolResult    = $this->callLLMWithFallback($bot, $systemPrompt, $messagesForLlm, $tools, $chatId, true);
                $reply         = $toolResult['reply'];
                $usedTools     = $toolResult['used_tools'];
                $inputTokens   = $toolResult['input_tokens'] ?? 0;
                $outputTokens  = $toolResult['output_tokens'] ?? 0;
            } else {
                $result       = $this->callLLMWithFallback($bot, $systemPrompt, $messagesForLlm, [], $chatId, false);
                $reply        = $result['text'] ?? $result['reply'] ?? '';
                $inputTokens  = $result['input_tokens'] ?? 0;
                $outputTokens = $result['output_tokens'] ?? 0;
            }

            $cost = LLMService::calculateCost($bot->llm_model, $inputTokens, $outputTokens);

            // Конвертируем markdown в Telegram HTML
            $reply = $this->markdownToTelegramHtml($reply);

            $history[] = ['role' => 'assistant', 'content' => $reply];
            Cache::put($cacheKey, array_slice($history, -40), now()->addDays(7));
            $bot->increment('messages_used');

            ChatLog::create([
                'bot_id'            => $bot->id,
                'telegram_user_id'  => (string) $userId,
                'telegram_username' => $username,
                'chat_type'         => $chatType ?? 'private',
                'chat_title'        => $chatTitle,
                'user_message'      => $logUserMessage,
                'bot_reply'         => $reply,
                'is_test'           => false,
                'input_tokens'      => $inputTokens,
                'output_tokens'     => $outputTokens,
                'cost_usd'          => $cost,
                'model_used'        => $bot->llm_model,
            ]);

            if ($cost > 0) {
                $bot->increment('cost_total_usd', $cost);
            }

            // ── Отправляем ответ ──────────────────────────────────
            $this->sendReply($bot, $chatId, $reply, $text, $isVoice, $usedTools);

        } catch (\Exception $e) {
            Log::error("Process error bot#{$bot->id}", ['error' => $e->getMessage()]);
            $this->telegram->sendMessage($bot->telegram_token, $chatId, 'Произошла ошибка. Попробуйте позже.');
            $this->notifyAdmin($bot, 'llm_error', $e->getMessage());
        }
    }

    // ── Парсинг сообщения ─────────────────────────────────────────

    private function parseMessage(Bot $bot, array $message): ?array
    {
        $chatId = $message['chat']['id'];
        $text     = null;
        $isVoice  = false;
        $isPhoto  = false;
        $fileId   = null;

        if (isset($message['text'])) {
            $text = $message['text'];
        } elseif (isset($message['voice']) || isset($message['audio'])) {
            $isVoice = true;
            $voice   = $message['voice'] ?? $message['audio'];
            $voiceFileId = $voice['file_id'] ?? null;
            if (!$voiceFileId) return null;

            $text = $this->transcribeVoice($bot, $voiceFileId);
            if (!$text) {
                $this->telegram->sendMessage($bot->telegram_token, $chatId,
                    'Не удалось распознать голосовое сообщение. Попробуйте ещё раз или напишите текстом.');
                return null;
            }
        } elseif (isset($message['photo'])) {
            $isPhoto = true;
            $photos  = $message['photo'];
            $photo   = end($photos);
            $fileId  = $photo['file_id'] ?? null;
            $text    = $message['caption'] ?? null;
            if (!$fileId) return null;
        } elseif (isset($message['document'])) {
            $doc      = $message['document'];
            $mimeType = $doc['mime_type'] ?? '';
            $fileName = $doc['file_name'] ?? 'file';
            $docFileId = $doc['file_id'] ?? null;
            $text     = $message['caption'] ?? null;
            if (!$docFileId) return null;

            if (str_starts_with($mimeType, 'image/')) {
                $isPhoto = true;
                $fileId  = $docFileId;
            } elseif (in_array($mimeType, ['text/plain', 'text/csv', 'text/tab-separated-values', 'application/csv'])) {
                $this->telegram->sendTyping($bot->telegram_token, $chatId);
                $fileData = $this->telegram->downloadFile($bot->telegram_token, $docFileId);
                if ($fileData) {
                    $fileText = mb_substr($fileData, 0, 15000);
                    $text = ($text ? "{$text}\n\n" : "") . "Содержимое файла «{$fileName}»:\n```\n{$fileText}\n```";
                } else {
                    $this->telegram->sendMessage($bot->telegram_token, $chatId, 'Не удалось загрузить файл.');
                    return null;
                }
            } elseif (in_array($mimeType, [
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'application/vnd.ms-excel',
                'application/x-xlsx',
            ])) {
                $this->telegram->sendTyping($bot->telegram_token, $chatId);
                $fileData = $this->telegram->downloadFile($bot->telegram_token, $docFileId);
                if ($fileData) {
                    $fileText = $this->extractExcelText($fileData, $fileName);
                    if ($fileText) {
                        $text = ($text ? "{$text}\n\n" : "") . "Содержимое таблицы «{$fileName}»:\n```\n{$fileText}\n```";
                    } else {
                        $this->telegram->sendMessage($bot->telegram_token, $chatId,
                            'Не удалось прочитать Excel файл. Попробуйте сохранить как CSV и отправить снова.');
                        return null;
                    }
                } else {
                    $this->telegram->sendMessage($bot->telegram_token, $chatId, 'Не удалось загрузить файл.');
                    return null;
                }
            } else {
                $this->telegram->sendMessage($bot->telegram_token, $chatId,
                    "Формат файла <b>{$mimeType}</b> пока не поддерживается.\n\nПоддерживаемые форматы:\n• Фото/скриншоты\n• CSV, TXT файлы\n• Excel (.xlsx, .xls)");
                return null;
            }
        } else {
            return null;
        }

        return compact('text', 'isVoice', 'isPhoto', 'fileId');
    }

    // ── Системный промпт ──────────────────────────────────────────

    private function buildSystemPrompt(Bot $bot, bool $isPhoto, bool $isVoice): string
    {
        $days   = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
        $months = ['','января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
        $now     = now('Europe/Moscow');
        $dateStr = $now->day . ' ' . $months[$now->month] . ' ' . $now->year . ' г., ' . $days[$now->dayOfWeek];
        $timeStr = $now->format('H:i');

        $systemPrompt = "Сегодня: {$dateStr}. Текущее время: {$timeStr}.\n\n" . ($bot->system_prompt ?? '');

        $systemPrompt .= "\n\nФОРМАТИРОВАНИЕ: Используй markdown для красивого оформления. Используй **жирный** для заголовков и важного. Используй списки с - или числами. Пиши структурировано и аккуратно.";

        if ($isPhoto) {
            $systemPrompt .= "\n\nПользователь отправил фотографию. Внимательно проанализируй изображение. Если на нём текст — прочитай и перескажи. Если объекты — опиши их. Если вопрос в подписи — ответь на него, используя то, что видишь на фото.";
        }

        if ($isVoice && !str_contains(strtolower($systemPrompt), 'голосов')) {
            $systemPrompt .= "\nПользователь отправил голосовое сообщение. Оно автоматически распознано в текст. Отвечай как на обычное сообщение.";
        }

        return $systemPrompt;
    }

    // ── Сборка инструментов ───────────────────────────────────────

    private function buildTools(Bot $bot): array
    {
        $tools = [];

        $hasGoogleTools = $bot->google_access_token && (
            $bot->google_calendar_enabled || $bot->google_tasks_enabled ||
            $bot->google_sheets_enabled || $bot->google_docs_enabled ||
            $bot->google_drive_enabled || $bot->google_gmail_enabled
        );
        if ($hasGoogleTools) {
            $tools = array_merge($tools, $this->google->getTools($bot));
        }

        $hasMailTools = $bot->mail_email && $bot->mail_password;
        if ($hasMailTools) {
            $tools = array_merge($tools, $this->mail->getTools($bot));
        }

        $hasKnowledge = $bot->knowledgeBase && $bot->knowledgeBase->documents()->where('status', 'ready')->exists();
        if ($hasKnowledge) {
            $tools[] = [
                'name'         => 'search_knowledge',
                'description'  => 'Поиск по базе знаний бота (документы, книги, справочники). Используй когда нужно найти информацию из загруженных документов.',
                'input_schema' => [
                    'type'       => 'object',
                    'required'   => ['query'],
                    'properties' => [
                        'query' => ['type' => 'string', 'description' => 'Поисковый запрос на русском или английском языке'],
                    ],
                ],
            ];
        }

        if (env('TAVILY_API_KEY')) {
            $tools[] = [
                'name'         => 'web_search',
                'description'  => 'Поиск информации в интернете. Используй для актуальных данных, новостей, поиска контрагентов, проверки фактов, любой информации которой нет в базе знаний.',
                'input_schema' => [
                    'type'       => 'object',
                    'required'   => ['query'],
                    'properties' => [
                        'query' => ['type' => 'string', 'description' => 'Поисковый запрос (на русском или английском)'],
                    ],
                ],
            ];
        }

        // Дедупликация
        if (!empty($tools)) {
            $seen = [];
            $uniqueTools = [];
            foreach ($tools as $tool) {
                $name = $tool['name'] ?? '';
                if ($name && !isset($seen[$name])) {
                    $seen[$name] = true;
                    $uniqueTools[] = $tool;
                }
            }
            $tools = $uniqueTools;
        }

        return $tools;
    }

    // ── Вызов LLM с fallback ──────────────────────────────────────

    private function callLLMWithFallback(Bot $bot, string $systemPrompt, array $messages, array $tools, int|string $chatId, bool $withTools): array
    {
        // Попытка 1: основной провайдер
        try {
            if ($withTools) {
                return $this->handleWithTools($bot->llm_provider, $bot->llm_api_key, $bot->llm_model, $systemPrompt, $messages, $tools, $chatId, $bot);
            } else {
                return $this->llm->chat(
                    provider: $bot->llm_provider, apiKey: $bot->llm_api_key,
                    model: $bot->llm_model, systemPrompt: $systemPrompt, history: $messages,
                );
            }
        } catch (\Exception $primary) {
            Log::warning("Primary LLM failed bot#{$bot->id}", [
                'provider' => $bot->llm_provider, 'error' => $primary->getMessage(),
            ]);
        }

        // Попытка 2: fallback
        $fallback = $this->getFallbackConfig($bot);
        if (!$fallback) {
            $this->notifyAdmin($bot, 'llm_error', "Primary LLM failed, no fallback: {$primary->getMessage()}");
            throw $primary;
        }

        Log::info("Trying fallback LLM for bot#{$bot->id}", ['provider' => $fallback['provider'], 'model' => $fallback['model']]);
        $this->notifyAdmin($bot, 'fallback_used', "Primary {$bot->llm_provider}/{$bot->llm_model} failed. Using fallback {$fallback['provider']}/{$fallback['model']}. Error: {$primary->getMessage()}");

        try {
            if ($withTools) {
                return $this->handleWithTools($fallback['provider'], $fallback['api_key'], $fallback['model'], $systemPrompt, $messages, $tools, $chatId, $bot);
            } else {
                return $this->llm->chat(
                    provider: $fallback['provider'], apiKey: $fallback['api_key'],
                    model: $fallback['model'], systemPrompt: $systemPrompt, history: $messages,
                );
            }
        } catch (\Exception $fallbackError) {
            $this->notifyAdmin($bot, 'llm_error', "Both LLMs failed. Primary: {$primary->getMessage()}. Fallback: {$fallbackError->getMessage()}");
            throw $fallbackError;
        }
    }

    private function getFallbackConfig(Bot $bot): ?array
    {
        // Per-bot fallback
        if ($bot->fallback_llm_provider && $bot->fallback_llm_api_key) {
            return [
                'provider' => $bot->fallback_llm_provider,
                'api_key'  => $bot->fallback_llm_api_key,
                'model'    => $bot->fallback_llm_model ?? 'gemini-2.0-flash',
            ];
        }

        // Глобальный fallback из config
        $provider = config('agenthub.fallback_llm_provider');
        $apiKey   = config('agenthub.fallback_llm_api_key');
        $model    = config('agenthub.fallback_llm_model', 'gemini-2.0-flash');

        if ($provider && $apiKey) {
            return compact('provider', 'model') + ['api_key' => $apiKey];
        }

        return null;
    }

    // ── Tool use loop ─────────────────────────────────────────────

    private function handleWithTools(string $provider, string $apiKey, string $model, string $systemPrompt, array $messages, array $tools, int|string $chatId, Bot $bot): array
    {
        $maxLoops  = 8;
        $usedTools = [];
        $totalInputTokens  = 0;
        $totalOutputTokens = 0;

        for ($i = 0; $i < $maxLoops; $i++) {
            $response = $this->llm->chatWithTools(
                provider: $provider, apiKey: $apiKey, model: $model,
                systemPrompt: $systemPrompt, messages: $messages, tools: $tools,
            );

            $content    = $response['content'] ?? [];
            $stopReason = $response['stop_reason'] ?? 'end_turn';
            $usage      = $response['usage'] ?? [];
            $totalInputTokens  += $usage['input_tokens'] ?? 0;
            $totalOutputTokens += $usage['output_tokens'] ?? 0;

            $toolUseBlocks = array_values(array_filter($content, fn($b) => ($b['type'] ?? '') === 'tool_use'));

            if (empty($toolUseBlocks) || $stopReason !== 'tool_use') {
                $textParts = array_filter($content, fn($b) => ($b['type'] ?? '') === 'text');
                $reply = implode('', array_map(fn($b) => $b['text'] ?? '', $textParts)) ?: 'Готово.';
                return ['reply' => $reply, 'used_tools' => array_unique($usedTools), 'input_tokens' => $totalInputTokens, 'output_tokens' => $totalOutputTokens];
            }

            $messages[] = ['role' => 'assistant', 'content' => $content];

            $toolResults = [];
            foreach ($toolUseBlocks as $block) {
                $toolName  = $block['name'] ?? 'unknown';
                $toolInput = $block['input'] ?? [];
                $toolId    = $block['id'] ?? '';

                $usedTools[] = $toolName;
                Log::info('Tool call', ['bot_id' => $bot->id, 'tool' => $toolName, 'input' => $toolInput]);
                $this->telegram->sendTyping($bot->telegram_token, $chatId);

                try {
                    if ($toolName === 'search_knowledge') {
                        $result = $this->executeKnowledgeSearch($bot, $toolInput);
                    } elseif ($toolName === 'web_search') {
                        $result = $this->executeWebSearch($toolInput);
                    } elseif (in_array($toolName, ['list_emails', 'read_email', 'send_email'])) {
                        $result = $this->mail->executeTool($bot, $toolName, $toolInput);
                    } else {
                        $result = $this->google->executeTool($bot, $toolName, $toolInput);
                    }
                } catch (\Exception $e) {
                    $result = 'Ошибка: ' . $e->getMessage();
                    Log::error('Tool error', ['bot_id' => $bot->id, 'tool' => $toolName, 'error' => $e->getMessage()]);
                }

                $toolResults[] = [
                    'type'        => 'tool_result',
                    'tool_use_id' => $toolId,
                    'content'     => $result,
                ];
            }

            $messages[] = ['role' => 'user', 'content' => $toolResults];
        }

        return ['reply' => 'Не удалось выполнить запрос — слишком много шагов обработки.', 'used_tools' => array_unique($usedTools), 'input_tokens' => $totalInputTokens, 'output_tokens' => $totalOutputTokens];
    }

    // ── Отправка ответа ───────────────────────────────────────────

    private function sendReply(Bot $bot, int|string $chatId, string $reply, string $text, bool $isVoice, array $usedTools): void
    {
        $wantsTextReply = $isVoice && preg_match(
            '/\b(ответь|напиши|отвечай|пиши|скажи|ответ|только)\b.*\bтекстом\b|\bтекстом\b.*\b(ответь|напиши|отвечай|пиши|скажи)\b/iu',
            $text
        );

        $usedDataTools = !empty(array_intersect($usedTools, ['web_search', 'list_emails', 'read_email']));

        $canVoiceReply = $isVoice && !$wantsTextReply && !$usedDataTools && $bot->elevenlabs_api_key && $bot->elevenlabs_voice_id;

        if ($canVoiceReply) {
            $voiceSent = $this->sendVoiceReply($bot, $chatId, $reply);
            if (!$voiceSent) {
                $this->sendLongMessage($bot->telegram_token, $chatId, $reply);
            }
        } else {
            $this->sendLongMessage($bot->telegram_token, $chatId, $reply);
        }
    }

    // ── Утилиты ───────────────────────────────────────────────────

    private function executeKnowledgeSearch(Bot $bot, array $input): string
    {
        $query = $input['query'] ?? '';
        if (!$query) return 'Ошибка: не указан поисковый запрос';

        $results = $this->knowledge->search($bot, $query, 5);
        if (empty($results)) return 'По запросу ничего не найдено в базе знаний.';

        $output = "Результаты поиска по базе знаний (запрос: \"{$query}\"):\n\n";
        foreach ($results as $i => $r) {
            $num = $i + 1;
            $output .= "--- Результат {$num} (документ: {$r['document_name']}, релевантность: {$r['score']}) ---\n";
            $output .= $r['text'] . "\n\n";
        }
        return $output;
    }

    private function executeWebSearch(array $input): string
    {
        $query = $input['query'] ?? '';
        if (!$query) return 'Ошибка: не указан поисковый запрос';

        try {
            $result = $this->webSearch->search($query, 5);
            return $result['text'] ?? 'Ничего не найдено.';
        } catch (\Exception $e) {
            return 'Ошибка поиска в интернете: ' . $e->getMessage();
        }
    }

    public function transcribeVoice(Bot $bot, string $fileId): ?string
    {
        $audioData = $this->telegram->downloadFile($bot->telegram_token, $fileId);
        if (!$audioData) {
            Log::error('Voice: failed to download', ['bot_id' => $bot->id]);
            return null;
        }

        $whisperKey = $bot->llm_provider === 'openai'
            ? $bot->llm_api_key
            : env('OPENAI_API_KEY', '');

        if (!$whisperKey) {
            Log::error('Voice: no OpenAI key', ['bot_id' => $bot->id]);
            return null;
        }

        try {
            $whisperKey = Crypt::decryptString($whisperKey);
        } catch (\Exception $e) {
            // Не зашифрован
        }

        $tmpFile = tempnam(sys_get_temp_dir(), 'voice_') . '.ogg';
        file_put_contents($tmpFile, $audioData);

        try {
            $response = Http::timeout(60)
                ->withToken($whisperKey)
                ->attach('file', file_get_contents($tmpFile), 'voice.ogg')
                ->post('https://api.openai.com/v1/audio/transcriptions', [
                    'model'    => 'whisper-1',
                    'language' => 'ru',
                ]);

            if ($response->failed()) {
                Log::error('Whisper error', ['bot_id' => $bot->id, 'body' => $response->body()]);
                return null;
            }

            return trim($response->json('text', '')) ?: null;
        } finally {
            @unlink($tmpFile);
        }
    }

    private function sendVoiceReply(Bot $bot, int|string $chatId, string $text): bool
    {
        $ttsText = mb_substr(strip_tags($text), 0, 2000);
        if (!$ttsText) return false;

        try {
            $apiKey = $bot->elevenlabs_api_key;
            try { $apiKey = Crypt::decryptString($apiKey); } catch (\Exception $e) {}

            $response = Http::withHeaders([
                'xi-api-key'   => $apiKey,
                'Content-Type' => 'application/json',
            ])->timeout(60)->post(
                "https://api.elevenlabs.io/v1/text-to-speech/{$bot->elevenlabs_voice_id}",
                [
                    'text'           => $ttsText,
                    'model_id'       => 'eleven_multilingual_v2',
                    'voice_settings' => ['stability' => 0.5, 'similarity_boost' => 0.75],
                ]
            );

            if ($response->failed()) {
                Log::error('ElevenLabs error', ['bot_id' => $bot->id, 'status' => $response->status()]);
                return false;
            }

            $tmpMp3 = tempnam(sys_get_temp_dir(), 'tts_') . '.mp3';
            $tmpOgg = tempnam(sys_get_temp_dir(), 'tts_') . '.ogg';
            file_put_contents($tmpMp3, $response->body());

            exec("ffmpeg -i {$tmpMp3} -c:a libopus -b:a 64k {$tmpOgg} -y 2>/dev/null", $out, $code);

            $sent = false;
            if ($code === 0 && file_exists($tmpOgg) && filesize($tmpOgg) > 0) {
                $this->telegram->sendVoice($bot->telegram_token, $chatId, $tmpOgg);
                $sent = true;
            }

            @unlink($tmpMp3);
            @unlink($tmpOgg);
            return $sent;
        } catch (\Exception $e) {
            Log::error('TTS error', ['bot_id' => $bot->id, 'error' => $e->getMessage()]);
            return false;
        }
    }

    public function sendLongMessage(string $token, int|string $chatId, string $text): void
    {
        if (mb_strlen($text) <= 4000) {
            $this->telegram->sendMessage($token, $chatId, $text);
            return;
        }

        $chunks = [];
        while (mb_strlen($text) > 0) {
            if (mb_strlen($text) <= 4000) { $chunks[] = $text; break; }
            $cut = mb_strrpos(mb_substr($text, 0, 4000), "\n");
            if (!$cut || $cut < 2000) $cut = mb_strrpos(mb_substr($text, 0, 4000), ' ');
            if (!$cut || $cut < 2000) $cut = 4000;
            $chunks[] = mb_substr($text, 0, $cut);
            $text = mb_substr($text, $cut);
        }

        foreach ($chunks as $chunk) {
            $this->telegram->sendMessage($token, $chatId, trim($chunk));
        }
    }

    public function markdownToTelegramHtml(string $text): string
    {
        $text = strip_tags($text);
        $text = str_replace(['&', '<', '>'], ['&amp;', '&lt;', '&gt;'], $text);
        $text = preg_replace('/```[\w]*\n?(.*?)```/s', '<pre>$1</pre>', $text);
        $text = preg_replace('/`([^`]+?)`/', '<code>$1</code>', $text);
        $text = preg_replace('/^#{1,6}\s+(.+)$/m', '<b>$1</b>', $text);
        $text = preg_replace('/\*\*(.+?)\*\*/s', '<b>$1</b>', $text);
        $text = preg_replace('/__(.+?)__/s', '<b>$1</b>', $text);
        $text = preg_replace('/(?<!\w)\*([^*]+?)\*(?!\w)/', '<i>$1</i>', $text);
        $text = preg_replace('/(?<!\w)_([^_]+?)_(?!\w)/', '<i>$1</i>', $text);
        $text = preg_replace('/~~(.+?)~~/s', '<s>$1</s>', $text);
        $text = preg_replace('/^[\s]*[-*+]\s+/m', '• ', $text);
        $text = preg_replace('/\[([^\]]+?)\]\(([^\)]+?)\)/', '<a href="$2">$1</a>', $text);
        $text = preg_replace('/^[-*_]{3,}\s*$/m', '———', $text);
        $text = preg_replace('/^&gt;\s*/m', '│ ', $text);
        $text = preg_replace('/\n{3,}/', "\n\n", $text);
        return trim($text);
    }

    private function buildImageContent(string $provider, string $base64, string $mediaType, string $text): array|string
    {
        if (in_array($provider, ['anthropic', 'google'])) {
            return [
                ['type' => 'image', 'source' => ['type' => 'base64', 'media_type' => $mediaType, 'data' => $base64]],
                ['type' => 'text', 'text' => $text],
            ];
        }

        if (in_array($provider, ['openai', 'grok'])) {
            return [
                ['type' => 'image_url', 'image_url' => ['url' => "data:{$mediaType};base64,{$base64}"]],
                ['type' => 'text', 'text' => $text],
            ];
        }

        return $text . "\n\n[Провайдер не поддерживает анализ изображений]";
    }

    private function extractExcelText(string $fileData, string $fileName): ?string
    {
        $tmpFile = tempnam(sys_get_temp_dir(), 'excel_');
        file_put_contents($tmpFile, $fileData);

        try {
            if (class_exists(\PhpOffice\PhpSpreadsheet\IOFactory::class)) {
                $spreadsheet = \PhpOffice\PhpSpreadsheet\IOFactory::load($tmpFile);
                $output = '';
                foreach ($spreadsheet->getAllSheets() as $sheet) {
                    $sheetName = $sheet->getTitle();
                    $output .= "=== Лист: {$sheetName} ===\n";
                    foreach ($sheet->toArray() as $row) {
                        $values = array_map(fn($v) => $v !== null ? (string)$v : '', $row);
                        $output .= implode("\t", $values) . "\n";
                    }
                    $output .= "\n";
                }
                return mb_substr(trim($output), 0, 15000);
            }

            $zip = new \ZipArchive();
            if ($zip->open($tmpFile) !== true) return null;
            $xml = $zip->getFromName('xl/sharedStrings.xml');
            $sheetXml = $zip->getFromName('xl/worksheets/sheet1.xml');
            $zip->close();
            if (!$sheetXml) return null;

            $strings = [];
            if ($xml) {
                preg_match_all('/<si>.*?<t[^>]*>(.*?)<\/t>.*?<\/si>/s', $xml, $matches);
                $strings = $matches[1] ?? [];
            }

            preg_match_all('/<row[^>]*>(.*?)<\/row>/s', $sheetXml, $rows);
            $output = '';
            foreach ($rows[1] ?? [] as $row) {
                preg_match_all('/<c\s[^>]*>(.*?)<\/c>/s', $row, $cells);
                $rowValues = [];
                foreach ($cells[0] ?? [] as $cell) {
                    preg_match('/<v>(.*?)<\/v>/', $cell, $val);
                    $value = $val[1] ?? '';
                    if (preg_match('/t="s"/', $cell) && isset($strings[(int)$value])) {
                        $value = html_entity_decode($strings[(int)$value]);
                    }
                    $rowValues[] = $value;
                }
                $output .= implode("\t", $rowValues) . "\n";
            }

            return mb_substr(trim($output), 0, 15000) ?: null;
        } catch (\Exception $e) {
            Log::error('Excel parse error', ['file' => $fileName, 'error' => $e->getMessage()]);
            return null;
        } finally {
            @unlink($tmpFile);
        }
    }

    // ── Уведомления админу ────────────────────────────────────────

    public function notifyAdmin(Bot $bot, string $type, string $details): void
    {
        $token  = config('agenthub.admin_telegram_bot_token');
        $chatId = config('agenthub.admin_telegram_chat_id');

        if (!$token || !$chatId) return;

        $emoji = match($type) {
            'webhook_error'  => '🔴',
            'llm_error'      => '🟠',
            'polling_crash'  => '💀',
            'fallback_used'  => '🟡',
            default          => '⚠️',
        };

        $label = match($type) {
            'webhook_error'  => 'Ошибка webhook',
            'llm_error'      => 'Ошибка LLM',
            'polling_crash'  => 'Polling упал',
            'fallback_used'  => 'Fallback LLM',
            default          => 'Уведомление',
        };

        $text = "{$emoji} <b>{$label}</b>\n"
              . "Бот: {$bot->name} (#{$bot->id})\n"
              . "Время: " . now('Europe/Moscow')->format('d.m.Y H:i:s') . "\n"
              . "Детали: " . mb_substr($details, 0, 500);

        try {
            Http::post("https://api.telegram.org/bot{$token}/sendMessage", [
                'chat_id'    => $chatId,
                'text'       => $text,
                'parse_mode' => 'HTML',
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to notify admin', ['error' => $e->getMessage()]);
        }
    }
}
