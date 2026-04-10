<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Bot;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;

class BotPollingController extends Controller
{
    public function start(Bot $bot): JsonResponse
    {
        if (!$bot->telegram_token) {
            return response()->json(['error' => 'Telegram token not configured'], 422);
        }

        $name    = "bot-poll-{$bot->id}";
        $apiPath = config('agenthub.api_path', '/var/www/agenthub/api');

        // Check if already running
        exec("pm2 show {$name} 2>&1", $checkOutput, $checkCode);
        $checkText = implode("\n", $checkOutput);
        if ($checkCode === 0 && str_contains($checkText, 'online')) {
            return response()->json(['status' => 'already_running', 'message' => 'Polling already running']);
        }

        // Delete old process if exists (stopped/errored)
        exec("pm2 delete {$name} 2>/dev/null");

        // Start new PM2 process
        $cmd = "cd {$apiPath} && pm2 start \"php artisan bot:poll {$bot->id}\" --name {$name} 2>&1";
        exec($cmd, $output, $code);

        Log::info('Polling start', ['bot_id' => $bot->id, 'code' => $code, 'output' => implode("\n", $output)]);

        if ($code === 0) {
            return response()->json(['status' => 'started', 'message' => "Polling started for bot #{$bot->id}"]);
        }

        return response()->json(['status' => 'error', 'message' => implode("\n", $output)], 500);
    }

    public function stop(Bot $bot): JsonResponse
    {
        $name = "bot-poll-{$bot->id}";

        exec("pm2 stop {$name} 2>&1", $stopOutput, $stopCode);
        exec("pm2 delete {$name} 2>&1", $delOutput, $delCode);

        Log::info('Polling stop', ['bot_id' => $bot->id, 'stop_code' => $stopCode, 'del_code' => $delCode]);

        return response()->json(['status' => 'stopped', 'message' => "Polling stopped for bot #{$bot->id}"]);
    }

    public function status(Bot $bot): JsonResponse
    {
        $name = "bot-poll-{$bot->id}";

        exec("pm2 show {$name} 2>&1", $output, $code);
        $text = implode("\n", $output);

        if ($code !== 0 || str_contains($text, 'doesn\'t exist')) {
            return response()->json(['status' => 'stopped', 'pm2_name' => $name]);
        }

        // Parse status from pm2 show output
        $status = 'unknown';
        if (preg_match('/status\s+│\s+(\w+)/', $text, $m)) {
            $status = $m[1]; // online, stopped, errored
        }

        $uptime = null;
        if (preg_match('/uptime\s+│\s+(.+?)│/', $text, $m)) {
            $uptime = trim($m[1]);
        }

        $restarts = null;
        if (preg_match('/restarts\s+│\s+(\d+)/', $text, $m)) {
            $restarts = (int) $m[1];
        }

        return response()->json([
            'status'   => $status,
            'pm2_name' => $name,
            'uptime'   => $uptime,
            'restarts' => $restarts,
        ]);
    }
}
