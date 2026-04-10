<?php
namespace App\Jobs;

use App\Models\Call;
use App\Models\CallCampaign;
use App\Services\ZadarmaService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;

class ProcessCallCampaign implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 1;
    public int $timeout = 3600;

    public function __construct(public CallCampaign $campaign) {}

    public function handle(ZadarmaService $zadarma): void
    {
        $campaign = $this->campaign->fresh();
        $callBot = $campaign->callBot;

        if ($campaign->status !== 'running') return;

        $pendingCalls = Call::where('call_campaign_id', $campaign->id)
            ->where('status', 'pending')
            ->get();

        foreach ($pendingCalls as $call) {
            $campaign->refresh();
            if ($campaign->status !== 'running') break;

            // Контроль конкурентности
            $maxWait = 60;
            $waited = 0;
            $activeCalls = Call::where('call_campaign_id', $campaign->id)
                ->whereIn('status', ['calling', 'in_progress'])
                ->count();

            while ($activeCalls >= $campaign->max_concurrent && $waited < $maxWait) {
                sleep(5);
                $waited += 5;
                $campaign->refresh();
                if ($campaign->status !== 'running') return;

                $activeCalls = Call::where('call_campaign_id', $campaign->id)
                    ->whereIn('status', ['calling', 'in_progress'])
                    ->count();
            }

            // Запускаем звонок
            try {
                $call->update(['status' => 'calling', 'started_at' => now()]);
                $this->initiateCall($zadarma, $callBot, $call, $campaign);
            } catch (\Exception $e) {
                $call->update([
                    'status'      => 'failed',
                    'fail_reason' => $e->getMessage(),
                    'ended_at'    => now(),
                ]);
                $campaign->increment('completed_calls');
                $campaign->increment('failed_calls');

                Log::error('Campaign call failed', [
                    'campaign_id' => $campaign->id,
                    'call_id'     => $call->id,
                    'error'       => $e->getMessage(),
                ]);
            }

            // Задержка между звонками
            sleep(2);
        }
    }

    private function initiateCall(ZadarmaService $zadarma, $callBot, Call $call, CallCampaign $campaign): void
    {
        $result = $zadarma->initiateCall($callBot, $call);

        Log::info('Campaign call started', [
            'campaign_id' => $campaign->id,
            'call_id'     => $call->id,
            'phone'       => $call->phone,
        ]);
    }
}
