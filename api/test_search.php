<?php
// Тестовый скрипт для проверки поиска
require __DIR__ . '/vendor/autoload.php';
$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make('Illuminate\Contracts\Console\Kernel')->bootstrap();

$bot = App\Models\Bot::find(1);
$ks = app(App\Services\KnowledgeService::class);

echo "=== Статистика ===\n";
$stats = $ks->getStats($bot);
print_r($stats);

echo "\n=== Поиск: 'какие LLM провайдеры' ===\n";
$results = $ks->search($bot, 'какие LLM провайдеры');
foreach ($results as $r) {
    echo "Score: {$r['score']} | Doc: {$r['document_name']}\n";
    echo substr($r['text'], 0, 200) . "\n\n";
}

echo "\n=== Поиск: 'голосовые сообщения ElevenLabs' ===\n";
$results = $ks->search($bot, 'голосовые сообщения ElevenLabs');
foreach ($results as $r) {
    echo "Score: {$r['score']} | Doc: {$r['document_name']}\n";
    echo substr($r['text'], 0, 200) . "\n\n";
}

echo "DONE\n";
