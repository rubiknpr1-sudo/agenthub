<?php
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BotController;
use App\Http\Controllers\Api\BotPollingController;
use App\Http\Controllers\Api\LlmTestController;
use App\Http\Controllers\Api\ChatLogController;
use App\Http\Controllers\Api\GoogleOAuthController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\KnowledgeController;
use App\Http\Controllers\Api\TelegramController;
use App\Http\Controllers\Api\MailController;
use App\Http\Controllers\Api\CallBotController;
use App\Http\Controllers\Api\CallWebhookController;
use App\Http\Controllers\Api\ScheduledMessageController;
use App\Http\Controllers\Api\MemoryController;
use App\Http\Controllers\Api\ReminderController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\ClientController;
use App\Http\Controllers\Api\PlanController;
use App\Http\Controllers\Api\MonitorController;
use App\Http\Controllers\Api\BotTemplateController;
use App\Http\Middleware\ReadOnlyMiddleware;
use Illuminate\Support\Facades\Route;

// Публичные
Route::post('/auth/login', [AuthController::class, 'login']);

// Telegram webhook (без авторизации)
Route::post('/telegram/webhook/{botId}/{secret}', [TelegramController::class, 'webhook']);

// Google OAuth callback (без авторизации — вызывается Google)
Route::get('/google/callback', [GoogleOAuthController::class, 'callback']);

// Novofon webhook (без авторизации — вызывается Novofon)
Route::match(['get', 'post'], '/zadarma/webhook', [CallWebhookController::class, 'handle']);

// Публичные маршруты (без авторизации) — для лендинга
Route::get('/public/plans',    [PlanController::class,     'index']);
Route::get('/public/settings', [SettingsController::class, 'publicSettings']);

// Защищённые
Route::middleware(['auth:sanctum', ReadOnlyMiddleware::class])->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    Route::apiResource('bots', BotController::class);
    Route::post('/bots/{bot}/clone', [BotController::class, 'clone']);

    // Dashboard
    Route::get('/dashboard/stats', [DashboardController::class, 'stats']);

    // Глобальные логи (все боты)
    Route::get('/logs', [ChatLogController::class, 'globalIndex']);
    Route::get('/logs/export', [ChatLogController::class, 'exportCsv']);
    Route::get('/logs/bot-counts', [ChatLogController::class, 'botCounts']);

    // Telegram webhook управление
    Route::post('/bots/{bot}/webhook/register', [TelegramController::class, 'register']);
    Route::delete('/bots/{bot}/webhook', [TelegramController::class, 'unregister']);
    Route::get('/bots/{bot}/webhook', [TelegramController::class, 'status']);

    // Логи и тест-чат для конкретного бота
    Route::get('/bots/{bot}/logs', [ChatLogController::class, 'index']);
    Route::get('/bots/{bot}/logs/{userId}', [ChatLogController::class, 'userHistory']);
    Route::post('/bots/{bot}/test-chat', [ChatLogController::class, 'testChat']);
    Route::post('/bots/{bot}/test-chat/clear', [ChatLogController::class, 'clearTestChat']);
    Route::get('/bots/{bot}/stats', [ChatLogController::class, 'stats']);

    // Google OAuth
    Route::get('/bots/{bot}/google/oauth-url', [GoogleOAuthController::class, 'oauthUrl']);
    Route::get('/bots/{bot}/google/status', [GoogleOAuthController::class, 'status']);
    Route::delete('/bots/{bot}/google', [GoogleOAuthController::class, 'disconnect']);
    Route::patch('/bots/{bot}/google/services', [GoogleOAuthController::class, 'updateServices']);

    // LLM тест ключа
    Route::post('/llm/test-key', [LlmTestController::class, 'testKey']);

    // Polling управление
    Route::post('/bots/{bot}/polling/start', [BotPollingController::class, 'start']);
    Route::post('/bots/{bot}/polling/stop', [BotPollingController::class, 'stop']);
    Route::get('/bots/{bot}/polling/status', [BotPollingController::class, 'status']);

    // Почта (IMAP)
    Route::post('/bots/{bot}/mail/connect', [MailController::class, 'connect']);
    Route::get('/bots/{bot}/mail/status', [MailController::class, 'status']);
    Route::delete('/bots/{bot}/mail', [MailController::class, 'disconnect']);

    // База знаний (RAG)
    Route::get('/bots/{bot}/knowledge', [KnowledgeController::class, 'index']);
    Route::post('/bots/{bot}/knowledge/upload-text', [KnowledgeController::class, 'uploadText']);
    Route::post('/bots/{bot}/knowledge/upload-file', [KnowledgeController::class, 'uploadFile']);
    Route::delete('/bots/{bot}/knowledge/documents/{document}', [KnowledgeController::class, 'deleteDocument']);
    Route::patch('/bots/{bot}/knowledge/documents/{document}/toggle-permanent', [KnowledgeController::class, 'togglePermanent']);
    Route::delete('/bots/{bot}/knowledge', [KnowledgeController::class, 'destroy']);

    // Рассылки (scheduled messages)
    Route::get('/bots/{bot}/broadcast-recipients', [ScheduledMessageController::class, 'recipients']);
    Route::get('/bots/{bot}/scheduled-messages', [ScheduledMessageController::class, 'index']);
    Route::post('/bots/{bot}/scheduled-messages', [ScheduledMessageController::class, 'store']);
    Route::patch('/bots/{bot}/scheduled-messages/{scheduledMessage}', [ScheduledMessageController::class, 'update']);
    Route::delete('/bots/{bot}/scheduled-messages/{scheduledMessage}', [ScheduledMessageController::class, 'destroy']);

    // Память о пользователях
    Route::get('/bots/{bot}/memories', [MemoryController::class, 'index']);
    Route::get('/bots/{bot}/memories/{userId}', [MemoryController::class, 'show']);
    Route::put('/bots/{bot}/memories/{userId}', [MemoryController::class, 'update']);
    Route::delete('/bots/{bot}/memories/{userId}', [MemoryController::class, 'destroy']);
    Route::delete('/bots/{bot}/memories', [MemoryController::class, 'destroyAll']);

    // Напоминания
    Route::get('/bots/{bot}/reminders', [ReminderController::class, 'index']);
    Route::delete('/bots/{bot}/reminders', [ReminderController::class, 'destroyAll']);
    Route::delete('/bots/{bot}/reminders/{reminder}', [ReminderController::class, 'destroy']);

    // Admin маршруты
    Route::prefix('admin')->group(function () {
        Route::apiResource('clients', ClientController::class);
        Route::apiResource('plans',   PlanController::class);
        Route::get('settings',  [SettingsController::class, 'index']);
        Route::put('settings',  [SettingsController::class, 'update']);
        Route::get('stats',     [AdminController::class,    'stats']);
    });

    // Шаблоны ботов
    Route::get('/bot-templates', [BotTemplateController::class, 'index']);
    Route::get('/bot-templates/{id}', [BotTemplateController::class, 'show']);

    // Звонковые боты
    Route::apiResource('call-bots', CallBotController::class);
    Route::get('/call-bots-available-bots', [CallBotController::class, 'availableBots']);
    Route::post('/call-bots/{callBot}/calls/test', [CallBotController::class, 'testCall']);
    Route::get('/call-bots/{callBot}/calls', [CallBotController::class, 'callsList']);
    Route::get('/call-bots/{callBot}/calls/stats', [CallBotController::class, 'callStats']);

    // Кампании обзвона
    Route::post('/call-bots/{callBot}/campaigns', [CallBotController::class, 'createCampaign']);
    Route::get('/call-bots/{callBot}/campaigns', [CallBotController::class, 'campaignsList']);
    Route::post('/call-bots/{callBot}/campaigns/{campaign}/start', [CallBotController::class, 'startCampaign']);
    Route::post('/call-bots/{callBot}/campaigns/{campaign}/pause', [CallBotController::class, 'pauseCampaign']);

    // Мониторы
    Route::get('bots/{bot}/monitors', [MonitorController::class, 'index']);
    Route::post('bots/{bot}/monitors', [MonitorController::class, 'store']);
    Route::put('bots/{bot}/monitors/{monitor}', [MonitorController::class, 'update']);
    Route::delete('bots/{bot}/monitors/{monitor}', [MonitorController::class, 'destroy']);
    Route::post('bots/{bot}/monitors/{monitor}/run', [MonitorController::class, 'run']);
});
