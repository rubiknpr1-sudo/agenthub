/**
 * VoxEngine сценарий для AI-обзвона AgentHub
 * ────────────────────────────────────────────
 * Загружается в Voximplant → Applications → Scenarios
 *
 * Поток: звонок → приветствие (TTS) → ASR → HTTP webhook → LLM ответ → TTS → цикл
 */

var customData = JSON.parse(VoxEngine.customData() || '{}');
var callId     = customData.call_id;
var botId      = customData.bot_id;
var phone      = customData.phone;
var callerId   = customData.caller_id;
var greeting   = customData.greeting || 'Здравствуйте!';
var language   = customData.language || 'ru-RU';
var webhookUrl = customData.webhook_url;

var transcript = [];
var callStartTime = Date.now();
var call = null;
var asr = null;

// ── Старт звонка ──
VoxEngine.addEventListener(AppEvents.Started, function(e) {
    call = VoxEngine.callPSTN(phone, callerId);
    call.addEventListener(CallEvents.Connected, onCallConnected);
    call.addEventListener(CallEvents.Disconnected, onCallEnded);
    call.addEventListener(CallEvents.Failed, onCallFailed);
});

// ── Звонок подключён ──
function onCallConnected(e) {
    Logger.write('Call connected to ' + phone);

    // Уведомляем бэкенд
    httpPost(webhookUrl + '/hangup', {
        call_id: callId, bot_id: botId,
        status: 'in_progress', duration: 0, transcript: []
    });

    // Создаём ASR
    asr = VoxEngine.createASR({
        profile: VoiceList.Yandex.ASR.ru_RU,
        language: language
    });
    call.sendMediaTo(asr);

    // Произносим приветствие
    sayText(greeting, function() {
        transcript.push({ role: 'assistant', text: greeting });
        startListening();
    });
}

// ── Слушаем речь ──
function startListening() {
    // Таймаут тишины — 10 секунд
    var silenceTimer = setTimeout(function() {
        sayAndHangup('Видимо вам неудобно говорить. Всего доброго, до свидания!');
    }, 10000);

    asr.addEventListener(ASREvents.Result, function(asrEvent) {
        asr.removeEventListener(ASREvents.Result);
        clearTimeout(silenceTimer);

        var text = asrEvent.text;
        if (!text || text.trim() === '') {
            startListening();
            return;
        }

        Logger.write('ASR result: ' + text);
        transcript.push({ role: 'user', text: text });

        // Отправляем на бэкенд для LLM
        httpPost(webhookUrl + '/respond', {
            call_id: callId, bot_id: botId, text: text
        }, function(response) {
            var data = JSON.parse(response);
            var replyText = data.text || 'Извините, не расслышал.';

            transcript.push({ role: 'assistant', text: replyText });

            sayText(replyText, function() {
                startListening();
            });
        }, function(err) {
            Logger.write('Webhook error: ' + err);
            sayAndHangup('Извините, произошла техническая ошибка. Всего доброго!');
        });
    });
}

// ── TTS: произнести текст ──
function sayText(text, onFinished) {
    var tts = VoxEngine.createTTSPlayer(text, {
        language: language
    });
    tts.addEventListener(PlayerEvents.PlaybackFinished, function() {
        if (onFinished) onFinished();
    });
    tts.sendMediaTo(call);
}

// ── Прощание и завершение ──
function sayAndHangup(text) {
    transcript.push({ role: 'assistant', text: text });
    sayText(text, function() {
        call.hangup();
    });
}

// ── Звонок завершён ──
function onCallEnded(e) {
    var duration = Math.round((Date.now() - callStartTime) / 1000);
    Logger.write('Call ended. Duration: ' + duration + 's');

    httpPost(webhookUrl + '/hangup', {
        call_id: callId, bot_id: botId,
        duration: duration, transcript: transcript, status: 'completed'
    }, function() {
        VoxEngine.terminate();
    }, function() {
        VoxEngine.terminate();
    });
}

// ── Звонок не удался ──
function onCallFailed(e) {
    var status = 'failed';
    if (e.code == 486) status = 'busy';
    if (e.code == 408 || e.code == 480) status = 'no_answer';

    Logger.write('Call failed: ' + e.code + ' ' + status);

    httpPost(webhookUrl + '/hangup', {
        call_id: callId, bot_id: botId,
        duration: 0, transcript: [], status: status
    }, function() {
        VoxEngine.terminate();
    }, function() {
        VoxEngine.terminate();
    });
}

// ── HTTP POST helper ──
function httpPost(url, data, onSuccess, onError) {
    var options = new Net.HttpRequestOptions();
    options.method = 'POST';
    options.headers = ['Content-Type: application/json'];
    options.postData = JSON.stringify(data);
    options.timeout = 30;

    Net.httpRequestAsync(url, options).then(function(response) {
        if (onSuccess) onSuccess(response.text);
    }).catch(function(err) {
        Logger.write('HTTP error: ' + JSON.stringify(err));
        if (onError) onError(err);
    });
}
