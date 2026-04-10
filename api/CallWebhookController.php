<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Call;
use App\Models\CallBot;
use App\Services\LLMService;
use App\Services\KnowledgeService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class CallWebhookController extends Controller
{
    public function __construct(
        private LLMService $llm,
        private KnowledgeService $knowledge,
    ) {}

    /**
     * POST /api/zadarma/webhook
     * Novofon уведомляет о событиях звонков.
     */
    public function handle(Request $request)
    {
        // Проверка доступности URL (Novofon шлёт GET с zd_echo)
        if ($request->has('zd_echo')) {
            return response($request->input('zd_echo'));
        }

        $event = $request->input('event');

        Log::info('Novofon webhook', [
            'event' => $event,
            'data'  => $request->all(),
        ]);

        switch ($event) {
            case 'NOTIFY_OUT_START':
                return $this->handleOutStart($request);

            case 'NOTIFY_OUT_END':
                return $this->handleOutEnd($request);

            case 'NOTIFY_END':
                return $this->handleEnd($request);

            case 'NOTIFY_RECORD':
                return $this->handleRecord($request);

            default:
                return response()->json(['ok' => true]);
        }
    }

    /** Исходящий звонок начат */
    private function handleOutStart(Request $request)
    {
        $destination = $request->input('destination');
        $pbxCallId   = $request->input('pbx_call_id');

        // Ищем звонок по номеру телефона и статусу "calling"
        $call = Call::where('phone', 'LIKE', '%' . substr($destination, -10))
            ->where('status', 'calling')
            ->orderByDesc('created_at')
            ->first();

        if ($call) {
            $call->update([
                'zadarma_call_id' => $pbxCallId,
                'status'          => 'in_progress',
            ]);
        }

        return response()->json(['ok' => true]);
    }

    /** Исходящий звонок завершён */
    private function handleOutEnd(Request $request)
    {
        $pbxCallId   = $request->input('pbx_call_id');
        $duration    = (int) $request->input('duration', 0);
        $disposition = $request->input('disposition', 'answered');

        $call = Call::where('zadarma_call_id', $pbxCallId)->first();

        if (!$call) {
            Log::warning('Novofon OUT_END: call not found', ['pbx_call_id' => $pbxCallId]);
            return response()->json(['ok' => true]);
        }

        $statusMap = [
            'answered'   => 'completed',
            'busy'       => 'busy',
            'cancel'     => 'failed',
            'no answer'  => 'no_answer',
            'failed'     => 'failed',
            'no money'   => 'failed',
            'unallocated number' => 'failed',
        ];

        $status = $statusMap[$disposition] ?? 'completed';

        $call->update([
            'status'           => $status,
            'duration_seconds' => $duration,
            'ended_at'         => now(),
            'fail_reason'      => $status !== 'completed' ? $disposition : null,
        ]);

        // Обновить счётчики кампании
        if ($call->call_campaign_id) {
            $campaign = $call->campaign;
            if ($campaign) {
                $campaign->increment('completed_calls');
                if ($status === 'completed') {
                    $campaign->increment('successful_calls');
                } else {
                    $campaign->increment('failed_calls');
                }
                if ($campaign->completed_calls >= $campaign->total_contacts) {
                    $campaign->update([
                        'status'       => 'completed',
                        'completed_at' => now(),
                    ]);
                }
            }
        }

        // Обновить счётчик звонков бота
        $call->callBot?->increment('calls_count');

        Log::info('Call ended', [
            'call_id'     => $call->id,
            'status'      => $status,
            'duration'    => $duration,
            'disposition' => $disposition,
        ]);

        return response()->json(['ok' => true]);
    }

    /** Входящий звонок завершён (на случай обратных звонков) */
    private function handleEnd(Request $request)
    {
        // Логика аналогична handleOutEnd
        return $this->handleOutEnd($request);
    }

    /** Запись звонка готова */
    private function handleRecord(Request $request)
    {
        $pbxCallId     = $request->input('pbx_call_id');
        $callIdWithRec = $request->input('call_id_with_rec');

        $call = Call::where('zadarma_call_id', $pbxCallId)->first();

        if ($call) {
            Log::info('Call recording available', [
                'call_id'          => $call->id,
                'call_id_with_rec' => $callIdWithRec,
            ]);
            // Можно скачать запись и обработать через STT
            // TODO: реализовать скачивание и транскрибацию
        }

        return response()->json(['ok' => true]);
    }
}
