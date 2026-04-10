<?php

return [
    'fallback_llm_provider' => env('FALLBACK_LLM_PROVIDER'),
    'fallback_llm_api_key'  => env('FALLBACK_LLM_API_KEY'),
    'fallback_llm_model'    => env('FALLBACK_LLM_MODEL', 'gemini-2.0-flash'),

    'admin_telegram_bot_token' => env('ADMIN_TELEGRAM_BOT_TOKEN'),
    'admin_telegram_chat_id'   => env('ADMIN_TELEGRAM_CHAT_ID'),

    'api_path' => env('API_PATH', '/var/www/agenthub/api'),
];
