<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Bot;
use App\Services\GoogleService;
use Illuminate\Http\Request;

class GoogleOAuthController extends Controller
{
    public function __construct(private GoogleService $google) {}

    public function oauthUrl(Bot $bot)
    {
        if (!config('services.google.client_id')) {
            return response()->json(['error' => 'Google OAuth не настроен'], 422);
        }
        return response()->json(['url' => $this->google->getOAuthUrl($bot->id)]);
    }

    public function callback(Request $request)
    {
        $html = function(string $type, array $data = []) {
            $json = json_encode(array_merge(['type' => $type], $data));
            return response("<script>if(window.opener)window.opener.postMessage({$json},'*');window.close();</script>")
                ->header('Content-Type', 'text/html');
        };

        if ($request->query('error')) {
            return $html('google_oauth_error', ['error' => $request->query('error')]);
        }

        $botId = (int) str_replace('bot_', '', $request->query('state', ''));
        $bot   = Bot::find($botId);
        if (!$bot) return $html('google_oauth_error', ['error' => 'Bot not found']);

        try {
            $this->google->exchangeCode($bot, $request->query('code'));
            return $html('google_oauth_success', ['email' => $bot->fresh()->google_email]);
        } catch (\Exception $e) {
            return $html('google_oauth_error', ['error' => $e->getMessage()]);
        }
    }

    public function disconnect(Bot $bot)
    {
        $bot->update([
            'google_access_token'     => null,
            'google_refresh_token'    => null,
            'google_token_expires_at' => null,
            'google_email'            => null,
        ]);
        return response()->json(['ok' => true]);
    }

    public function status(Bot $bot)
    {
        return response()->json([
            'connected' => !empty($bot->google_access_token),
            'email'     => $bot->google_email,
            'calendar'  => (bool) $bot->google_calendar_enabled,
            'drive'     => (bool) $bot->google_drive_enabled,
            'docs'      => (bool) $bot->google_docs_enabled,
            'sheets'    => (bool) $bot->google_sheets_enabled,
            'tasks'     => (bool) $bot->google_tasks_enabled,
            'gmail'     => (bool) $bot->google_gmail_enabled,
        ]);
    }

    public function updateServices(Bot $bot, Request $request)
    {
        $bot->update($request->only([
            'google_calendar_enabled',
            'google_drive_enabled',
            'google_docs_enabled',
            'google_sheets_enabled',
            'google_tasks_enabled',
            'google_gmail_enabled',
        ]));
        return response()->json(['ok' => true]);
    }
}
