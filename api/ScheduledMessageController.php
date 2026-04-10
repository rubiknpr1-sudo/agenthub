<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Bot;
use App\Models\ChatLog;
use App\Models\ScheduledMessage;
use Illuminate\Http\Request;

class ScheduledMessageController extends Controller
{
    /** Список рассылок бота */
    public function index(Bot $bot)
    {
        $messages = ScheduledMessage::where('bot_id', $bot->id)
            ->orderByDesc('created_at')
            ->get();

        return response()->json($messages);
    }

    /** Создать рассылку */
    public function store(Bot $bot, Request $request)
    {
        $data = $request->validate([
            'message'       => 'required|string|max:4000',
            'target_type'   => 'sometimes|in:all,user',
            'target_id'     => 'nullable|string',
            'schedule_type' => 'sometimes|in:once,daily,weekly',
            'scheduled_at'  => 'required|date',
            'timezone'      => 'nullable|string',
        ]);

        $data['bot_id']      = $bot->id;
        $data['next_send_at'] = $data['scheduled_at'];

        $msg = ScheduledMessage::create($data);

        return response()->json($msg, 201);
    }

    /** Обновить рассылку */
    public function update(Bot $bot, ScheduledMessage $scheduledMessage, Request $request)
    {
        $data = $request->validate([
            'message'       => 'sometimes|string|max:4000',
            'target_type'   => 'sometimes|in:all,user',
            'target_id'     => 'nullable|string',
            'schedule_type' => 'sometimes|in:once,daily,weekly',
            'scheduled_at'  => 'sometimes|date',
            'timezone'      => 'nullable|string',
            'status'        => 'sometimes|in:active,paused',
        ]);

        if (isset($data['scheduled_at'])) {
            $data['next_send_at'] = $data['scheduled_at'];
        }

        $scheduledMessage->update($data);

        return response()->json($scheduledMessage);
    }

    /** Удалить рассылку */
    public function destroy(Bot $bot, ScheduledMessage $scheduledMessage)
    {
        $scheduledMessage->delete();
        return response()->json(['ok' => true]);
    }

    /** Получить список пользователей бота (для выбора target) */
    public function recipients(Bot $bot)
    {
        $users = ChatLog::where('bot_id', $bot->id)
            ->where('is_test', false)
            ->selectRaw('telegram_user_id, telegram_username, count(*) as msg_count, max(created_at) as last_at')
            ->groupBy('telegram_user_id', 'telegram_username')
            ->orderByDesc('last_at')
            ->get();

        return response()->json($users);
    }
}
