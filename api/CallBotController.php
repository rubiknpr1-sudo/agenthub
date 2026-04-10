<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Bot;
use App\Models\Call;
use App\Models\CallBot;
use App\Models\CallCampaign;
use App\Jobs\ProcessCallCampaign;
use App\Services\ZadarmaService;
use Illuminate\Http\Request;

class CallBotController extends Controller
{
    public function __construct(private ZadarmaService $zadarma) {}

    /** Список звонковых ботов */
    public function index()
    {
        $callBots = CallBot::with('linkedBot:id,name')
            ->orderByDesc('created_at')
            ->get()
            ->map(function ($cb) {
                $cb->linked_bot_name = $cb->linkedBot?->name;
                return $cb;
            });

        return response()->json($callBots);
    }

    /** Создать звонкового бота */
    public function store(Request $request)
    {
        $data = $request->validate([
            'name'              => 'required|string|max:255',
            'linked_bot_id'     => 'nullable|integer|exists:bots,id',
            'llm_provider'      => 'nullable|string',
            'llm_api_key'       => 'nullable|string',
            'llm_model'         => 'nullable|string',
            'system_prompt'     => 'nullable|string',
            'zadarma_key'       => 'nullable|string',
            'zadarma_secret'    => 'nullable|string',
            'zadarma_sip'       => 'nullable|string',
            'zadarma_caller_id' => 'nullable|string',
            'elevenlabs_api_key'  => 'nullable|string',
            'elevenlabs_voice_id' => 'nullable|string',
            'greeting_text'     => 'nullable|string|max:1000',
        ]);

        $callBot = CallBot::create($data);

        return response()->json($callBot->load('linkedBot:id,name'), 201);
    }

    /** Детали звонкового бота */
    public function show(CallBot $callBot)
    {
        $callBot->load('linkedBot:id,name');
        $callBot->linked_bot_name = $callBot->linkedBot?->name;
        return response()->json($callBot);
    }

    /** Обновить звонкового бота */
    public function update(Request $request, CallBot $callBot)
    {
        $data = $request->validate([
            'name'              => 'sometimes|string|max:255',
            'linked_bot_id'     => 'nullable|integer|exists:bots,id',
            'llm_provider'      => 'nullable|string',
            'llm_api_key'       => 'nullable|string',
            'llm_model'         => 'nullable|string',
            'system_prompt'     => 'nullable|string',
            'zadarma_key'       => 'nullable|string',
            'zadarma_secret'    => 'nullable|string',
            'zadarma_sip'       => 'nullable|string',
            'zadarma_caller_id' => 'nullable|string',
            'elevenlabs_api_key'  => 'nullable|string',
            'elevenlabs_voice_id' => 'nullable|string',
            'greeting_text'     => 'nullable|string|max:1000',
            'is_active'         => 'nullable|boolean',
        ]);

        $callBot->update($data);

        return response()->json($callBot->fresh()->load('linkedBot:id,name'));
    }

    /** Удалить звонкового бота */
    public function destroy(CallBot $callBot)
    {
        $callBot->delete();
        return response()->json(['ok' => true]);
    }

    /** Список ботов для привязки (выбор linked_bot_id) */
    public function availableBots()
    {
        return response()->json(
            Bot::select('id', 'name', 'is_active')->orderBy('name')->get()
        );
    }

    /** Тестовый звонок */
    public function testCall(Request $request, CallBot $callBot)
    {
        $request->validate(['phone' => 'required|string']);

        if (!$callBot->zadarma_key || !$callBot->zadarma_secret) {
            return response()->json(['error' => 'Novofon не настроен'], 422);
        }

        $call = Call::create([
            'call_bot_id' => $callBot->id,
            'phone'       => $request->phone,
            'status'      => 'calling',
            'started_at'  => now(),
        ]);

        try {
            $result = $this->zadarma->initiateCall($callBot, $call);
            return response()->json(['call_id' => $call->id, 'status' => 'calling']);
        } catch (\Exception $e) {
            $call->update(['status' => 'failed', 'fail_reason' => $e->getMessage(), 'ended_at' => now()]);
            return response()->json(['error' => $e->getMessage()], 422);
        }
    }

    /** Список звонков */
    public function callsList(CallBot $callBot, Request $request)
    {
        $calls = Call::where('call_bot_id', $callBot->id)
            ->orderByDesc('created_at')
            ->paginate($request->query('per_page', 20));
        return response()->json($calls);
    }

    /** Статистика звонков */
    public function callStats(CallBot $callBot)
    {
        return response()->json([
            'total_calls'      => Call::where('call_bot_id', $callBot->id)->count(),
            'completed_calls'  => Call::where('call_bot_id', $callBot->id)->where('status', 'completed')->count(),
            'failed_calls'     => Call::where('call_bot_id', $callBot->id)->whereIn('status', ['failed', 'no_answer', 'busy'])->count(),
            'avg_duration'     => (int) Call::where('call_bot_id', $callBot->id)->where('status', 'completed')->avg('duration_seconds'),
            'total_campaigns'  => CallCampaign::where('call_bot_id', $callBot->id)->count(),
            'active_campaigns' => CallCampaign::where('call_bot_id', $callBot->id)->where('status', 'running')->count(),
        ]);
    }

    /** Создать кампанию обзвона */
    public function createCampaign(Request $request, CallBot $callBot)
    {
        $request->validate([
            'name'             => 'required|string|max:255',
            'contacts'         => 'required|array|min:1',
            'contacts.*.phone' => 'required|string',
            'contacts.*.name'  => 'nullable|string',
            'max_concurrent'   => 'nullable|integer|min:1|max:10',
        ]);

        $contacts = $request->input('contacts');

        $campaign = CallCampaign::create([
            'call_bot_id'    => $callBot->id,
            'name'           => $request->name,
            'status'         => 'draft',
            'max_concurrent' => $request->input('max_concurrent', 3),
            'total_contacts' => count($contacts),
        ]);

        foreach ($contacts as $contact) {
            Call::create([
                'call_bot_id'      => $callBot->id,
                'call_campaign_id' => $campaign->id,
                'phone'            => $contact['phone'],
                'contact_name'     => $contact['name'] ?? null,
                'status'           => 'pending',
            ]);
        }

        return response()->json($campaign->load('calls'), 201);
    }

    /** Список кампаний */
    public function campaignsList(CallBot $callBot)
    {
        return response()->json(
            CallCampaign::where('call_bot_id', $callBot->id)->orderByDesc('created_at')->get()
        );
    }

    /** Запустить кампанию */
    public function startCampaign(CallBot $callBot, CallCampaign $campaign)
    {
        if (!in_array($campaign->status, ['draft', 'paused'])) {
            return response()->json(['error' => 'Кампания не может быть запущена'], 422);
        }

        $campaign->update([
            'status'     => 'running',
            'started_at' => $campaign->started_at ?? now(),
        ]);

        ProcessCallCampaign::dispatch($campaign);

        return response()->json($campaign->fresh());
    }

    /** Пауза кампании */
    public function pauseCampaign(CallBot $callBot, CallCampaign $campaign)
    {
        $campaign->update(['status' => 'paused']);
        return response()->json($campaign->fresh());
    }
}
