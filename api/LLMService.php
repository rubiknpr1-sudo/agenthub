<?php
namespace App\Services;

use Illuminate\Support\Facades\Http;

class LLMService
{
    // Цены за 1M токенов (USD)
    const PRICING = [
        // Anthropic
        'claude-sonnet-4-5-20250514'  => ['input' => 3.0,   'output' => 15.0],
        'claude-sonnet-4-6'           => ['input' => 3.0,   'output' => 15.0],
        'claude-haiku-3-5-20241022'   => ['input' => 0.80,  'output' => 4.0],
        'claude-haiku-4-5-20251001'   => ['input' => 1.0,   'output' => 5.0],
        // OpenAI
        'gpt-4o-mini'                 => ['input' => 0.15,  'output' => 0.60],
        'gpt-4o'                      => ['input' => 2.50,  'output' => 10.0],
        'gpt-4.1-mini'                => ['input' => 0.40,  'output' => 1.60],
        'gpt-4.1-nano'                => ['input' => 0.10,  'output' => 0.40],
        // Google
        'gemini-1.5-flash'            => ['input' => 0.075, 'output' => 0.30],
        'gemini-2.0-flash'            => ['input' => 0.10,  'output' => 0.40],
        'gemini-2.5-flash'            => ['input' => 0.15,  'output' => 0.60],
        'gemini-1.5-pro'              => ['input' => 1.25,  'output' => 5.0],
        // Grok
        'grok-2-1212'                 => ['input' => 2.0,   'output' => 10.0],
        'grok-3-mini-fast'            => ['input' => 0.30,  'output' => 0.50],
    ];

    public static function calculateCost(string $model, int $inputTokens, int $outputTokens): float
    {
        $price = self::PRICING[$model] ?? ['input' => 1.0, 'output' => 5.0];
        return ($inputTokens * $price['input'] + $outputTokens * $price['output']) / 1_000_000;
    }

    /**
     * Чат — возвращает массив ['text', 'input_tokens', 'output_tokens']
     */
    public function chat(string $provider, string $apiKey, string $model, string $systemPrompt, array $history): array
    {
        return match($provider) {
            'anthropic' => $this->anthropic($apiKey, $model, $systemPrompt, $history),
            'openai'    => $this->openai($apiKey, $model, $systemPrompt, $history),
            'google'    => $this->google($apiKey, $model, $systemPrompt, $history),
            'grok'      => $this->grok($apiKey, $model, $systemPrompt, $history),
            default     => throw new \Exception("Unknown provider: {$provider}"),
        };
    }

    /**
     * Чат с поддержкой tool_use (Anthropic).
     * Возвращает raw response от API (content blocks, stop_reason, usage).
     */
    public function chatWithTools(string $provider, string $apiKey, string $model, string $systemPrompt, array $messages, array $tools = []): array
    {
        if ($provider === 'anthropic' && !empty($tools)) {
            return $this->anthropicRaw($apiKey, $model, $systemPrompt, $messages, $tools);
        }

        if ($provider === 'google' && !empty($tools)) {
            return $this->geminiRaw($apiKey, $model, $systemPrompt, $messages, $tools);
        }

        // Для остальных провайдеров — простой чат без инструментов
        $result = $this->chat($provider, $apiKey, $model, $systemPrompt, $messages);
        return [
            'content'       => [['type' => 'text', 'text' => $result['text']]],
            'stop_reason'   => 'end_turn',
            'usage'         => [
                'input_tokens'  => $result['input_tokens'],
                'output_tokens' => $result['output_tokens'],
            ],
        ];
    }

    // ── Anthropic (simple chat) ─────────────────────────────────────────

    private function anthropic(string $apiKey, string $model, string $systemPrompt, array $history): array
    {
        $r = Http::withHeaders([
            'x-api-key'         => $apiKey,
            'anthropic-version' => '2023-06-01',
            'content-type'      => 'application/json',
        ])->timeout(120)->post('https://api.anthropic.com/v1/messages', [
            'model'      => $model ?: 'claude-sonnet-4-5-20250514',
            'max_tokens' => 4096,
            'system'     => $systemPrompt,
            'messages'   => $history,
        ]);

        if ($r->failed()) {
            throw new \Exception('Anthropic: ' . $r->status() . ' — ' . ($r->json('error.message') ?? $r->body()));
        }

        return [
            'text'          => $r->json('content.0.text') ?? '',
            'input_tokens'  => $r->json('usage.input_tokens') ?? 0,
            'output_tokens' => $r->json('usage.output_tokens') ?? 0,
        ];
    }

    // ── Anthropic (with tools — raw response) ───────────────────────────

    private function anthropicRaw(string $apiKey, string $model, string $systemPrompt, array $messages, array $tools): array
    {
        // Sanitize: tool_use input must be an object {}, not an empty array []
        foreach ($messages as &$msg) {
            if (!is_array($msg['content'] ?? null)) continue;
            foreach ($msg['content'] as &$block) {
                if (($block['type'] ?? '') === 'tool_use' && isset($block['input']) && is_array($block['input']) && empty($block['input'])) {
                    $block['input'] = (object)[];
                }
            }
        }
        unset($msg, $block);

        $body = [
            'model'      => $model ?: 'claude-sonnet-4-5-20250514',
            'max_tokens' => 4096,
            'system'     => $systemPrompt,
            'messages'   => $messages,
        ];

        if (!empty($tools)) {
            $body['tools'] = $tools;
        }

        $r = Http::withHeaders([
            'x-api-key'         => $apiKey,
            'anthropic-version' => '2023-06-01',
            'content-type'      => 'application/json',
        ])->timeout(120)->post('https://api.anthropic.com/v1/messages', $body);

        if ($r->failed()) {
            throw new \Exception('Anthropic: ' . $r->status() . ' — ' . ($r->json('error.message') ?? $r->body()));
        }

        return $r->json();
    }

    // ── OpenAI ──────────────────────────────────────────────────────────

    private function openai(string $apiKey, string $model, string $systemPrompt, array $history): array
    {
        $messages = [];
        if ($systemPrompt) {
            $messages[] = ['role' => 'system', 'content' => $systemPrompt];
        }
        foreach ($history as $msg) {
            $messages[] = ['role' => $msg['role'], 'content' => $msg['content']];
        }

        $r = Http::withToken($apiKey)->timeout(120)
            ->post('https://api.openai.com/v1/chat/completions', [
                'model'      => $model ?: 'gpt-4o-mini',
                'max_tokens' => 4096,
                'messages'   => $messages,
            ]);

        if ($r->failed()) {
            throw new \Exception('OpenAI: ' . $r->status() . ' — ' . ($r->json('error.message') ?? $r->body()));
        }

        return [
            'text'          => $r->json('choices.0.message.content') ?? '',
            'input_tokens'  => $r->json('usage.prompt_tokens') ?? 0,
            'output_tokens' => $r->json('usage.completion_tokens') ?? 0,
        ];
    }

    // ── Google Gemini ───────────────────────────────────────────────────

    private function google(string $apiKey, string $model, string $systemPrompt, array $history): array
    {
        $model = $model ?: 'gemini-1.5-flash';

        $contents = [];
        foreach ($history as $msg) {
            $role = $msg['role'] === 'assistant' ? 'model' : 'user';
            $content = $msg['content'];

            if (is_string($content)) {
                $contents[] = ['role' => $role, 'parts' => [['text' => $content]]];
            } elseif (is_array($content)) {
                $parts = [];
                foreach ($content as $block) {
                    $type = $block['type'] ?? '';
                    if ($type === 'text') {
                        $parts[] = ['text' => $block['text']];
                    } elseif ($type === 'image') {
                        $parts[] = ['inlineData' => [
                            'mimeType' => $block['source']['media_type'] ?? 'image/jpeg',
                            'data'     => $block['source']['data'] ?? '',
                        ]];
                    }
                }
                if (!empty($parts)) {
                    $contents[] = ['role' => $role, 'parts' => $parts];
                }
            }
        }

        $body = ['contents' => $contents];
        if ($systemPrompt) {
            $body['systemInstruction'] = ['parts' => [['text' => $systemPrompt]]];
        }

        $r = Http::timeout(120)
            ->post("https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$apiKey}", $body);

        if ($r->failed()) {
            throw new \Exception('Gemini: ' . $r->status() . ' — ' . $r->body());
        }

        return [
            'text'          => $r->json('candidates.0.content.parts.0.text') ?? '',
            'input_tokens'  => $r->json('usageMetadata.promptTokenCount') ?? 0,
            'output_tokens' => $r->json('usageMetadata.candidatesTokenCount') ?? 0,
        ];
    }

    // ── Google Gemini (with tools — normalized to Anthropic format) ──────

    private function geminiRaw(string $apiKey, string $model, string $systemPrompt, array $messages, array $tools): array
    {
        $model = $model ?: 'gemini-2.0-flash';

        // Конвертируем tools: Anthropic формат → Gemini формат
        $functionDeclarations = [];
        foreach ($tools as $tool) {
            $decl = [
                'name'        => $tool['name'],
                'description' => $tool['description'] ?? '',
            ];
            if (isset($tool['input_schema'])) {
                $decl['parameters'] = $tool['input_schema'];
            }
            $functionDeclarations[] = $decl;
        }

        // Маппинг tool_use_id → name (для tool_result → functionResponse)
        $toolNameMap = [];

        // Конвертируем messages: Anthropic формат → Gemini формат
        $contents = [];
        foreach ($messages as $msg) {
            $role    = $msg['role'] === 'assistant' ? 'model' : 'user';
            $content = $msg['content'];

            if (is_string($content)) {
                $contents[] = ['role' => $role, 'parts' => [['text' => $content]]];
            } elseif (is_array($content)) {
                $parts = [];
                foreach ($content as $block) {
                    $type = $block['type'] ?? '';

                    if ($type === 'text') {
                        $parts[] = ['text' => $block['text']];
                    } elseif ($type === 'image') {
                        $parts[] = ['inlineData' => [
                            'mimeType' => $block['source']['media_type'] ?? 'image/jpeg',
                            'data'     => $block['source']['data'] ?? '',
                        ]];
                    } elseif ($type === 'tool_use') {
                        $toolNameMap[$block['id']] = $block['name'];
                        $parts[] = ['functionCall' => [
                            'name' => $block['name'],
                            'args' => !empty($block['input']) ? $block['input'] : (object)[],
                        ]];
                    } elseif ($type === 'tool_result') {
                        $toolId = $block['tool_use_id'] ?? '';
                        $name   = $toolNameMap[$toolId] ?? 'unknown';
                        $parts[] = ['functionResponse' => [
                            'name'     => $name,
                            'response' => ['result' => $block['content'] ?? ''],
                        ]];
                    }
                }
                if (!empty($parts)) {
                    $contents[] = ['role' => $role, 'parts' => $parts];
                }
            }
        }

        $body = ['contents' => $contents];
        if ($systemPrompt) {
            $body['systemInstruction'] = ['parts' => [['text' => $systemPrompt]]];
        }
        $body['tools'] = [['functionDeclarations' => $functionDeclarations]];

        $r = Http::timeout(120)
            ->post("https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$apiKey}", $body);

        if ($r->failed()) {
            throw new \Exception('Gemini: ' . $r->status() . ' — ' . $r->body());
        }

        // Конвертируем ответ: Gemini → Anthropic формат
        $candidate = $r->json('candidates.0', []);
        $parts     = $candidate['content']['parts'] ?? [];

        $contentBlocks = [];
        $hasToolUse    = false;

        foreach ($parts as $part) {
            if (isset($part['text'])) {
                $contentBlocks[] = ['type' => 'text', 'text' => $part['text']];
            } elseif (isset($part['functionCall'])) {
                $hasToolUse = true;
                $fc = $part['functionCall'];
                $contentBlocks[] = [
                    'type'  => 'tool_use',
                    'id'    => 'toolu_' . bin2hex(random_bytes(12)),
                    'name'  => $fc['name'],
                    'input' => (array)($fc['args'] ?? []),
                ];
            }
        }

        if (empty($contentBlocks)) {
            $contentBlocks[] = ['type' => 'text', 'text' => 'Готово.'];
        }

        return [
            'content'     => $contentBlocks,
            'stop_reason' => $hasToolUse ? 'tool_use' : 'end_turn',
            'usage'       => [
                'input_tokens'  => $r->json('usageMetadata.promptTokenCount', 0),
                'output_tokens' => $r->json('usageMetadata.candidatesTokenCount', 0),
            ],
        ];
    }

    // ── Grok (xAI) ─────────────────────────────────────────────────────

    private function grok(string $apiKey, string $model, string $systemPrompt, array $history): array
    {
        $messages = [];
        if ($systemPrompt) {
            $messages[] = ['role' => 'system', 'content' => $systemPrompt];
        }
        foreach ($history as $msg) {
            $messages[] = ['role' => $msg['role'], 'content' => $msg['content']];
        }

        $r = Http::withToken($apiKey)->timeout(120)
            ->post('https://api.x.ai/v1/chat/completions', [
                'model'      => $model ?: 'grok-2-1212',
                'max_tokens' => 4096,
                'messages'   => $messages,
            ]);

        if ($r->failed()) {
            throw new \Exception('Grok: ' . $r->status() . ' — ' . ($r->json('error.message') ?? $r->body()));
        }

        return [
            'text'          => $r->json('choices.0.message.content') ?? '',
            'input_tokens'  => $r->json('usage.prompt_tokens') ?? 0,
            'output_tokens' => $r->json('usage.completion_tokens') ?? 0,
        ];
    }
}
