<?php
namespace App\Services;

use App\Models\Call;
use App\Models\CallBot;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class ZadarmaService
{
    /**
     * Инициировать исходящий звонок через Novofon Callback API.
     * Novofon сначала позвонит на SIP (наш номер), потом соединит с абонентом.
     */
    public function initiateCall(CallBot $callBot, Call $call): array
    {
        $key    = $callBot->zadarma_key;
        $secret = $callBot->zadarma_secret;
        $sip    = $callBot->zadarma_sip;

        if (!$key || !$secret) {
            throw new \Exception('Novofon ключи не настроены');
        }

        $params = [
            'from' => $sip ?: $callBot->zadarma_caller_id,
            'to'   => $call->phone,
        ];

        if ($callBot->zadarma_caller_id) {
            $params['caller_id'] = $callBot->zadarma_caller_id;
        }

        $response = $this->apiRequest($key, $secret, 'GET', '/v1/request/callback/', $params);

        if (($response['status'] ?? '') !== 'success') {
            throw new \Exception('Novofon callback failed: ' . json_encode($response));
        }

        return $response;
    }

    /**
     * Получить ссылку на запись звонка.
     */
    public function getRecordingUrl(CallBot $callBot, string $callIdWithRec, string $pbxCallId): ?string
    {
        $response = $this->apiRequest(
            $callBot->zadarma_key,
            $callBot->zadarma_secret,
            'GET',
            '/v1/pbx/record/request/',
            [
                'call_id'     => $callIdWithRec,
                'pbx_call_id' => $pbxCallId,
                'lifetime'    => 3600,
            ]
        );

        return $response['link'] ?? null;
    }

    /**
     * Получить статистику звонков из Novofon.
     */
    public function getStatistics(CallBot $callBot, string $start, string $end): array
    {
        return $this->apiRequest(
            $callBot->zadarma_key,
            $callBot->zadarma_secret,
            'GET',
            '/v1/statistics/',
            [
                'start' => $start,
                'end'   => $end,
            ]
        );
    }

    /**
     * Проверить подпись вебхука Novofon.
     */
    public function verifyWebhookSignature(string $key, string $secret, array $data, string $signature): bool
    {
        $dataString = '';
        ksort($data);
        foreach ($data as $k => $v) {
            if ($k === 'signature') continue;
            $dataString .= $v;
        }

        $expected = base64_encode(hash_hmac('sha1', $dataString, $secret, true));

        return hash_equals($expected, $signature);
    }

    /**
     * Выполнить API-запрос к Novofon.
     */
    private function apiRequest(string $key, string $secret, string $method, string $path, array $params = []): array
    {
        ksort($params);
        $paramsStr = http_build_query($params);

        $signStr = $path . $paramsStr . md5($paramsStr);
        $sign = base64_encode(hash_hmac('sha1', $signStr, $secret, true));

        $headers = [
            'Authorization' => $key . ':' . $sign,
        ];

        $url = 'https://api.novofon.com' . $path;

        try {
            if (strtoupper($method) === 'GET') {
                $response = Http::withHeaders($headers)->get($url, $params);
            } else {
                $response = Http::withHeaders($headers)->post($url, $params);
            }

            $result = $response->json();

            Log::debug('Novofon API response', [
                'path'   => $path,
                'status' => $response->status(),
                'body'   => $result,
            ]);

            return $result ?: [];
        } catch (\Exception $e) {
            Log::error('Novofon API error', [
                'path'  => $path,
                'error' => $e->getMessage(),
            ]);
            throw $e;
        }
    }
}
