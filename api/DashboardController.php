<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Bot;
use App\Models\ChatLog;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function stats()
    {
        $today = now()->startOfDay();
        $week  = now()->subDays(7)->startOfDay();
        $month = now()->subDays(30)->startOfDay();

        $allBots = Bot::all();
        $runningCount = 0;
        foreach ($allBots as $bot) {
            $name = "bot-poll-{$bot->id}";
            $out  = shell_exec("pm2 show {$name} 2>&1");
            if (str_contains($out ?? '', 'online')) $runningCount++;
        }

        // Daily messages + cost (7 days)
        $daily = ChatLog::where('is_test', false)
            ->where('created_at', '>=', $week)
            ->selectRaw("DATE(created_at) as date, count(*) as messages, COALESCE(SUM(cost_usd), 0) as cost")
            ->groupBy('date')
            ->orderBy('date')
            ->get();

        // Recent logs
        $recent = ChatLog::with('bot:id,name')
            ->where('is_test', false)
            ->orderByDesc('created_at')
            ->limit(8)
            ->get(['id', 'bot_id', 'telegram_username', 'user_message', 'bot_reply', 'created_at']);

        // Top bots (week)
        $topBots = ChatLog::where('is_test', false)
            ->where('created_at', '>=', $week)
            ->selectRaw('bot_id, count(*) as msg_count')
            ->groupBy('bot_id')
            ->orderByDesc('msg_count')
            ->limit(5)
            ->get()
            ->map(function ($r) {
                $bot = Bot::find($r->bot_id);
                return ['name' => $bot?->name ?? '—', 'count' => $r->msg_count];
            });

        // Model usage breakdown (30 days)
        $modelUsage = ChatLog::where('is_test', false)
            ->where('created_at', '>=', $month)
            ->whereNotNull('model_used')
            ->selectRaw("model_used, count(*) as count, COALESCE(SUM(cost_usd), 0) as cost, COALESCE(SUM(input_tokens), 0) as input_tokens, COALESCE(SUM(output_tokens), 0) as output_tokens")
            ->groupBy('model_used')
            ->orderByDesc('count')
            ->get();

        // Cost by day (30 days)
        $costDaily = ChatLog::where('is_test', false)
            ->where('created_at', '>=', $month)
            ->selectRaw("DATE(created_at) as date, COALESCE(SUM(cost_usd), 0) as cost, count(*) as messages")
            ->groupBy('date')
            ->orderBy('date')
            ->get();

        // Cost per bot (30 days)
        $costPerBot = ChatLog::where('is_test', false)
            ->where('created_at', '>=', $month)
            ->selectRaw("bot_id, COALESCE(SUM(cost_usd), 0) as cost, count(*) as messages, COALESCE(SUM(input_tokens + output_tokens), 0) as tokens")
            ->groupBy('bot_id')
            ->orderByDesc('cost')
            ->get()
            ->map(function ($r) {
                $bot = Bot::find($r->bot_id);
                return [
                    'name'     => $bot?->name ?? '—',
                    'cost'     => round((float) $r->cost, 4),
                    'messages' => $r->messages,
                    'tokens'   => $r->tokens,
                ];
            });

        // Total cost
        $costTotal = Bot::sum('cost_total_usd');
        $costToday = ChatLog::where('is_test', false)
            ->where('created_at', '>=', $today)
            ->sum('cost_usd');

        return response()->json([
            'bots_total'      => Bot::count(),
            'bots_active'     => Bot::where('is_active', true)->count(),
            'bots_running'    => $runningCount,
            'messages_today'  => ChatLog::where('is_test', false)->where('created_at', '>=', $today)->count(),
            'messages_week'   => ChatLog::where('is_test', false)->where('created_at', '>=', $week)->count(),
            'messages_total'  => ChatLog::where('is_test', false)->count(),
            'cost_total_usd'  => round((float) $costTotal, 4),
            'cost_today_usd'  => round((float) $costToday, 4),
            'daily'           => $daily,
            'recent'          => $recent,
            'top_bots'        => $topBots,
            'model_usage'     => $modelUsage,
            'cost_daily'      => $costDaily,
            'cost_per_bot'    => $costPerBot,
        ]);
    }
}
