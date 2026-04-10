<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\Bot;
use App\Services\KnowledgeService;
use Illuminate\Http\Request;

class BotController extends Controller {
    public function index() {
        return response()->json(Bot::with('knowledgeBase')->get());
    }

    public function store(Request $request) {
        $data = $request->validate([
            'name'=>'required|string',
            'system_prompt'=>'nullable|string','telegram_token'=>'nullable|string',
            'llm_provider'=>'required|in:anthropic,openai,google,grok',
            'llm_api_key'=>'required|string','llm_model'=>'nullable|string',
        ]);
        return response()->json(Bot::create($data), 201);
    }

    public function show(Bot $bot) {
        return response()->json($bot->load('knowledgeBase.documents'));
    }

    public function update(Request $request, Bot $bot) {
        $data = $request->validate([
            'name'=>'string','system_prompt'=>'nullable|string',
            'telegram_token'=>'nullable|string',
            'llm_provider'=>'in:anthropic,openai,google,grok',
            'llm_api_key'=>'nullable|string','llm_model'=>'nullable|string','is_active'=>'boolean',
            'elevenlabs_api_key'=>'nullable|string','elevenlabs_voice_id'=>'nullable|string',
            'fallback_llm_provider'=>'nullable|in:anthropic,openai,google,grok',
            'fallback_llm_api_key'=>'nullable|string','fallback_llm_model'=>'nullable|string',
        ]);
        $bot->update($data);
        return response()->json($bot->fresh());
    }

    public function destroy(Bot $bot) { $bot->delete(); return response()->json(null, 204); }

    public function clone(Request $request, Bot $bot) {
        $clone = Bot::create([
            'name'           => $bot->name . ' (копия)',
            'system_prompt'  => $bot->system_prompt,
            'llm_provider'   => $bot->llm_provider,
            'llm_model'      => $bot->llm_model,
            'fallback_llm_provider' => $bot->fallback_llm_provider,
            'fallback_llm_model'    => $bot->fallback_llm_model,
            // Google enabled-флаги (без токенов/email)
            'google_calendar_enabled' => $bot->google_calendar_enabled,
            'google_drive_enabled'    => $bot->google_drive_enabled,
            'google_docs_enabled'     => $bot->google_docs_enabled,
            'google_sheets_enabled'   => $bot->google_sheets_enabled,
            'google_tasks_enabled'    => $bot->google_tasks_enabled,
            'google_gmail_enabled'    => $bot->google_gmail_enabled,
            // Mail provider (без email/пароля)
            'mail_provider'       => $bot->mail_provider,
            // ElevenLabs voice (без ключа)
            'elevenlabs_voice_id' => $bot->elevenlabs_voice_id,
            // Обнулить
            'is_active'      => false,
            'messages_used'  => 0,
            'telegram_token' => null,
            'llm_api_key'    => null,
        ]);

        // Клонировать базу знаний если есть
        $kb = $bot->knowledgeBase;
        if ($kb) {
            app(KnowledgeService::class)->cloneKnowledgeBase($kb, $clone);
        }

        return response()->json($clone->load('knowledgeBase.documents'), 201);
    }
}
