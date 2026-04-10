<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Bot;
use App\Models\ChatLog;
use App\Services\LLMService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class ChatLogController extends Controller
{
    public function __construct(private LLMService $llm) {}

    /** Глобальные логи — все боты, с пагинацией, поиском, фильтром */
    public function globalIndex(Request $request)
    {
        $query = ChatLog::with('bot:id,name')
            ->where('is_test', false)
            ->orderByDesc('created_at');

        if ($botId = $request->query('bot_id')) {
            $query->where('bot_id', $botId);
        }

        if ($search = $request->query('search')) {
            $query->where(function($q) use ($search) {
                $q->where('user_message', 'ilike', "%{$search}%")
                  ->orWhere('bot_reply', 'ilike', "%{$search}%")
                  ->orWhere('telegram_username', 'ilike', "%{$search}%");
            });
        }

        // Фильтр по периоду
        if ($period = $request->query('period')) {
            $now = now();
            match ($period) {
                'today' => $query->where('created_at', '>=', $now->startOfDay()),
                'week'  => $query->where('created_at', '>=', $now->subDays(7)->startOfDay()),
                'month' => $query->where('created_at', '>=', $now->subDays(30)->startOfDay()),
                default => null,
            };
        }

        $logs = $query->paginate($request->query('per_page', 30));

        return response()->json($logs);
    }

    /** Счётчики сообщений по ботам (для фильтра) */
    public function botCounts()
    {
        $counts = ChatLog::where('is_test', false)
            ->selectRaw('bot_id, count(*) as count')
            ->groupBy('bot_id')
            ->pluck('count', 'bot_id');

        return response()->json($counts);
    }

    /** Список диалогов бота (сгруппировано по пользователю) */
    public function index(Bot $bot, Request $request)
    {
        $query = ChatLog::where('bot_id', $bot->id)
            ->where('is_test', false)
            ->orderByDesc('created_at');

        if ($search = $request->query('search')) {
            $query->where(function($q) use ($search) {
                $q->where('user_message', 'ilike', "%{$search}%")
                  ->orWhere('bot_reply', 'ilike', "%{$search}%")
                  ->orWhere('telegram_username', 'ilike', "%{$search}%");
            });
        }

        $users = ChatLog::where('bot_id', $bot->id)
            ->where('is_test', false)
            ->selectRaw('telegram_user_id, telegram_username, count(*) as msg_count, max(created_at) as last_at')
            ->groupBy('telegram_user_id', 'telegram_username')
            ->orderByDesc('last_at')
            ->get();

        return response()->json([
            'users' => $users,
            'total' => $query->count(),
        ]);
    }

    /** История конкретного пользователя */
    public function userHistory(Bot $bot, string $userId)
    {
        $logs = ChatLog::where('bot_id', $bot->id)
            ->where('telegram_user_id', $userId)
            ->where('is_test', false)
            ->orderBy('created_at')
            ->get(['id', 'user_message', 'bot_reply', 'created_at', 'telegram_username']);

        return response()->json($logs);
    }

    /** Тест-чат — отправить сообщение боту прямо из админки */
    public function testChat(Bot $bot, Request $request)
    {
        $request->validate(['message' => 'required|string|max:2000']);
        $text = $request->input('message');

        if (!$bot->llm_api_key) {
            return response()->json(['error' => 'API ключ не настроен'], 422);
        }

        $cacheKey = "test_chat_{$bot->id}_admin";
        $history  = Cache::get($cacheKey, []);
        $history[] = ['role' => 'user', 'content' => $text];

        try {
            $reply = $this->llm->chat(
                provider:     $bot->llm_provider,
                apiKey:       $bot->llm_api_key,
                model:        $bot->llm_model,
                systemPrompt: $bot->system_prompt ?? '',
                history:      array_slice($history, -20),
            );

            $history[] = ['role' => 'assistant', 'content' => $reply];
            Cache::put($cacheKey, array_slice($history, -20), now()->addHours(2));

            ChatLog::create([
                'bot_id'           => $bot->id,
                'telegram_user_id' => 'admin_test',
                'telegram_username'=> 'Admin',
                'user_message'     => $text,
                'bot_reply'        => $reply,
                'is_test'          => true,
            ]);

            return response()->json(['reply' => $reply]);
        } catch (\Exception $e) {
            return response()->json(['error' => $e->getMessage()], 500);
        }
    }

    /** Очистить историю тест-чата */
    public function clearTestChat(Bot $bot)
    {
        Cache::forget("test_chat_{$bot->id}_admin");
        return response()->json(['ok' => true]);
    }

    /** Экспорт логов в CSV */
    public function exportCsv(Request $request)
    {
        $query = ChatLog::with('bot:id,name')
            ->where('is_test', false)
            ->orderByDesc('created_at');

        if ($botId = $request->query('bot_id')) {
            $query->where('bot_id', $botId);
        }
        if ($search = $request->query('search')) {
            $query->where(function($q) use ($search) {
                $q->where('user_message', 'ilike', "%{$search}%")
                  ->orWhere('bot_reply', 'ilike', "%{$search}%")
                  ->orWhere('telegram_username', 'ilike', "%{$search}%");
            });
        }
        if ($period = $request->query('period')) {
            $now = now();
            match ($period) {
                'today' => $query->where('created_at', '>=', $now->startOfDay()),
                'week'  => $query->where('created_at', '>=', $now->subDays(7)->startOfDay()),
                'month' => $query->where('created_at', '>=', $now->subDays(30)->startOfDay()),
                default => null,
            };
        }

        $logs = $query->limit(5000)->get();

        $callback = function () use ($logs) {
            $handle = fopen('php://output', 'w');
            // BOM for Excel
            fwrite($handle, "\xEF\xBB\xBF");
            fputcsv($handle, ['Дата', 'Бот', 'Пользователь', 'Username', 'Сообщение', 'Ответ', 'Модель', 'Input tokens', 'Output tokens', 'Стоимость ($)']);
            foreach ($logs as $log) {
                fputcsv($handle, [
                    $log->created_at->format('Y-m-d H:i:s'),
                    $log->bot?->name ?? "Bot #{$log->bot_id}",
                    $log->telegram_user_id,
                    $log->telegram_username,
                    $log->user_message,
                    strip_tags($log->bot_reply),
                    $log->model_used ?? '',
                    $log->input_tokens ?? 0,
                    $log->output_tokens ?? 0,
                    $log->cost_usd ? number_format((float)$log->cost_usd, 6, '.', '') : '0',
                ]);
            }
            fclose($handle);
        };

        $filename = 'agenthub-logs-' . now()->format('Y-m-d') . '.csv';
        return response()->stream($callback, 200, [
            'Content-Type'        => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ]);
    }

    /** Статистика бота */
    public function stats(Bot $bot)
    {
        $today = now()->startOfDay();
        $week  = now()->subDays(7)->startOfDay();

        $dailyStats = ChatLog::where('bot_id', $bot->id)
            ->where('is_test', false)
            ->where('created_at', '>=', $week)
            ->selectRaw("DATE(created_at) as date, count(*) as messages")
            ->groupBy('date')
            ->orderBy('date')
            ->get();

        return response()->json([
            'messages_today'   => ChatLog::where('bot_id', $bot->id)->where('is_test', false)->where('created_at', '>=', $today)->count(),
            'messages_week'    => ChatLog::where('bot_id', $bot->id)->where('is_test', false)->where('created_at', '>=', $week)->count(),
            'messages_total'   => ChatLog::where('bot_id', $bot->id)->where('is_test', false)->count(),
            'unique_users'     => ChatLog::where('bot_id', $bot->id)->where('is_test', false)->distinct('telegram_user_id')->count(),
            'daily'            => $dailyStats,
        ]);
    }
}
