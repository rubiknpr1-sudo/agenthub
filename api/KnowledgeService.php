<?php

namespace App\Services;

use App\Models\Bot;
use App\Models\KbDocument;
use App\Models\KnowledgeBase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Smalot\PdfParser\Parser as PdfParser;

class KnowledgeService
{
    private string $qdrantUrl = 'http://localhost:6333';
    private string $embeddingModel = 'text-embedding-3-small';
    private int    $vectorSize = 1536;
    private int    $chunkSize = 2000;   // символов на чанк
    private int    $chunkOverlap = 100; // перекрытие

    // ── Управление коллекциями ────────────────────────────────────────

    /**
     * Получить или создать knowledge base для бота
     */
    public function getOrCreateKnowledgeBase(Bot $bot, string $name = 'default'): KnowledgeBase
    {
        $kb = KnowledgeBase::where('bot_id', $bot->id)->where('name', $name)->first();

        if (!$kb) {
            $collectionName = "bot_{$bot->id}_{$name}";
            $kb = KnowledgeBase::create([
                'bot_id'            => $bot->id,
                'name'              => $name,
                'qdrant_collection' => $collectionName,
            ]);
            $this->createQdrantCollection($collectionName);
        }

        return $kb;
    }

    private function createQdrantCollection(string $name): void
    {
        $exists = Http::get("{$this->qdrantUrl}/collections/{$name}");
        if ($exists->successful()) {
            return; // уже существует
        }

        $response = Http::put("{$this->qdrantUrl}/collections/{$name}", [
            'vectors' => [
                'size'     => $this->vectorSize,
                'distance' => 'Cosine',
            ],
        ]);

        if ($response->failed()) {
            throw new \Exception("Qdrant: не удалось создать коллекцию {$name}: " . $response->body());
        }

        Log::info('Qdrant collection created', ['name' => $name]);
    }

    public function deleteQdrantCollection(string $name): void
    {
        Http::delete("{$this->qdrantUrl}/collections/{$name}");
    }

    // ── Клонирование базы знаний ────────────────────────────────────

    /**
     * Клонировать базу знаний (KB + документы + Qdrant vectors) на нового бота
     */
    public function cloneKnowledgeBase(KnowledgeBase $source, Bot $targetBot): KnowledgeBase
    {
        $collectionName = "bot_{$targetBot->id}_default";

        $newKb = KnowledgeBase::create([
            'bot_id'            => $targetBot->id,
            'name'              => $source->name,
            'qdrant_collection' => $collectionName,
        ]);

        $this->createQdrantCollection($collectionName);

        // Маппинг старых document_id → новых
        $docIdMap = [];
        foreach ($source->documents as $doc) {
            $newDoc = KbDocument::create([
                'knowledge_base_id' => $newKb->id,
                'type'              => $doc->type,
                'name'              => $doc->name,
                'source'            => $doc->source,
                'status'            => $doc->status,
                'chunks_count'      => $doc->chunks_count,
            ]);
            $docIdMap[$doc->id] = $newDoc->id;
        }

        // Копируем векторы из Qdrant: scroll → upsert с новыми ID и document_id
        $this->cloneQdrantPoints($source->qdrant_collection, $collectionName, $docIdMap);

        Log::info('Knowledge base cloned', [
            'source_bot'  => $source->bot_id,
            'target_bot'  => $targetBot->id,
            'documents'   => count($docIdMap),
        ]);

        return $newKb;
    }

    /**
     * Скопировать все точки из одной Qdrant коллекции в другую
     */
    private function cloneQdrantPoints(string $sourceCollection, string $targetCollection, array $docIdMap): void
    {
        $offset = null;
        $pointIdCounter = 0;

        do {
            $body = [
                'limit'        => 100,
                'with_payload' => true,
                'with_vector'  => true,
            ];
            if ($offset !== null) {
                $body['offset'] = $offset;
            }

            $response = Http::timeout(60)->post(
                "{$this->qdrantUrl}/collections/{$sourceCollection}/points/scroll",
                $body
            );

            if ($response->failed()) {
                Log::error('Qdrant scroll failed', ['collection' => $sourceCollection, 'body' => $response->body()]);
                break;
            }

            $result = $response->json('result', []);
            $points = $result['points'] ?? [];
            $offset = $result['next_page_offset'] ?? null;

            if (empty($points)) {
                break;
            }

            // Пересобираем точки с новыми ID и обновлёнными document_id
            $newPoints = [];
            foreach ($points as $point) {
                $payload = $point['payload'] ?? [];
                $oldDocId = $payload['document_id'] ?? null;

                if ($oldDocId !== null && isset($docIdMap[$oldDocId])) {
                    $payload['document_id'] = $docIdMap[$oldDocId];
                }

                $newPoints[] = [
                    'id'      => ++$pointIdCounter + ($docIdMap ? max($docIdMap) * 100000 : 0),
                    'vector'  => $point['vector'],
                    'payload' => $payload,
                ];
            }

            Http::timeout(60)->put(
                "{$this->qdrantUrl}/collections/{$targetCollection}/points",
                ['points' => $newPoints]
            );
        } while ($offset !== null);
    }

    // ── Загрузка и индексация документа ───────────────────────────────

    /**
     * Загрузить текстовый документ
     */
    public function uploadText(KnowledgeBase $kb, string $name, string $text): KbDocument
    {
        $doc = KbDocument::create([
            'knowledge_base_id' => $kb->id,
            'type'              => 'text',
            'name'              => $name,
            'source'            => mb_substr($text, 0, 500) . '...',
            'status'            => 'processing',
            'is_permanent'  => true,
        ]);

        try {
            $chunks = $this->chunkText($text);
            $this->indexChunks($kb->qdrant_collection, $doc->id, $name, $chunks);

            $doc->update([
                'status'       => 'ready',
                'chunks_count' => count($chunks),
            ]);
        } catch (\Exception $e) {
            $doc->update([
                'status'        => 'error',
                'error_message' => $e->getMessage(),
            ]);
            Log::error('Knowledge upload error', ['doc_id' => $doc->id, 'error' => $e->getMessage()]);
        }

        return $doc;
    }

    /**
     * Загрузить PDF документ
     */
    public function uploadPdf(KnowledgeBase $kb, string $name, string $pdfContent): KbDocument
    {
        $doc = KbDocument::create([
            'knowledge_base_id' => $kb->id,
            'type'              => 'pdf',
            'name'              => $name,
            'status'            => 'processing',
            'is_permanent'  => true,
        ]);

        try {
            $tmpFile = tempnam(sys_get_temp_dir(), 'kb_pdf_') . '.pdf';
            file_put_contents($tmpFile, $pdfContent);

            $parser = new PdfParser();
            $pdf    = $parser->parseFile($tmpFile);
            $text   = $pdf->getText();
            @unlink($tmpFile);

            if (!trim($text)) {
                throw new \Exception('PDF не содержит текста (возможно, это скан)');
            }

            $chunks = $this->chunkText($text);
            $this->indexChunks($kb->qdrant_collection, $doc->id, $name, $chunks);

            $doc->update([
                'status'       => 'ready',
                'chunks_count' => count($chunks),
            ]);
        } catch (\Exception $e) {
            $doc->update([
                'status'        => 'error',
                'error_message' => $e->getMessage(),
            ]);
            Log::error('Knowledge PDF error', ['doc_id' => $doc->id, 'error' => $e->getMessage()]);
        }

        return $doc;
    }

    // ── Async processing (called from ProcessKbDocument job) ──────────

    public function processTextAsync(KnowledgeBase $kb, KbDocument $doc, string $text): void
    {
        $doc->update(['status' => 'processing']);

        $chunks = $this->chunkText($text);
        $this->indexChunks($kb->qdrant_collection, $doc->id, $doc->name, $chunks);

        $doc->update([
            'status'       => 'ready',
            'chunks_count' => count($chunks),
        ]);
    }

    public function processPdfAsync(KnowledgeBase $kb, KbDocument $doc, string $pdfContent): void
    {
        $doc->update(['status' => 'processing']);

        $tmpFile = tempnam(sys_get_temp_dir(), 'kb_pdf_') . '.pdf';
        file_put_contents($tmpFile, $pdfContent);

        // Используем pdftotext вместо PdfParser — экономит память (PdfParser вызывает OOM на сервере с 2GB RAM)
        $tmpTxt = tempnam(sys_get_temp_dir(), 'kb_txt_');
        exec("pdftotext -layout " . escapeshellarg($tmpFile) . " " . escapeshellarg($tmpTxt) . " 2>&1", $output, $exitCode);
        @unlink($tmpFile);

        if ($exitCode !== 0) {
            @unlink($tmpTxt);
            throw new \Exception('pdftotext failed: ' . implode(' ', $output));
        }

        // Читаем максимум 600KB — защита от огромных pdftotext выводов (сканы, битые PDF)
        // 600KB хватает для ~200K UTF-8 символов (150K символов = наш лимит)
        $fileSize = filesize($tmpTxt);
        Log::info("PDF txt size", ["doc_id" => $doc->id, "bytes" => $fileSize]);
        $text = file_get_contents($tmpTxt, false, null, 0, 600000); // Лимит 600KB = ~200K UTF-8 символов
        @unlink($tmpTxt);

        // Ограничиваем размер — максимум 150000 символов (иначе слишком много чанков и API calls)
        if (mb_strlen($text) > 150000) {
            $text = mb_substr($text, 0, 150000);
            Log::warning('PDF truncated to 150k chars', ['doc_id' => $doc->id, 'name' => $doc->name]);
        }

        if (!trim($text)) {
            throw new \Exception('PDF не содержит текста (возможно, это скан)');
        }

        $chunks = $this->chunkText($text);
        $this->indexChunks($kb->qdrant_collection, $doc->id, $doc->name, $chunks);

        $doc->update([
            'status'       => 'ready',
            'chunks_count' => count($chunks),
        ]);
    }

    // ── Удаление документа из индекса ─────────────────────────────────

    public function deleteDocument(KnowledgeBase $kb, KbDocument $doc): void
    {
        // Удаляем точки из Qdrant по фильтру document_id
        Http::post("{$this->qdrantUrl}/collections/{$kb->qdrant_collection}/points/delete", [
            'filter' => [
                'must' => [
                    ['key' => 'document_id', 'match' => ['value' => $doc->id]],
                ],
            ],
        ]);

        $doc->delete();
    }

    // ── Поиск ─────────────────────────────────────────────────────────

    /**
     * Поиск по базе знаний бота
     */
    public function search(Bot $bot, string $query, int $limit = 5): array
    {
        $kb = KnowledgeBase::where('bot_id', $bot->id)->first();
        if (!$kb) {
            return [];
        }

        $embedding = $this->getEmbedding($query);
        if (!$embedding) {
            return [];
        }

        $response = Http::post("{$this->qdrantUrl}/collections/{$kb->qdrant_collection}/points/search", [
            'vector'      => $embedding,
            'limit'       => $limit,
            'with_payload' => true,
            'score_threshold' => 0.3,
        ]);

        if ($response->failed()) {
            Log::error('Qdrant search error', ['bot_id' => $bot->id, 'body' => $response->body()]);
            return [];
        }

        $results = [];
        foreach ($response->json('result', []) as $point) {
            $payload = $point['payload'] ?? [];
            $results[] = [
                'text'          => $payload['text'] ?? '',
                'document_name' => $payload['document_name'] ?? '',
                'chunk_index'   => $payload['chunk_index'] ?? 0,
                'score'         => round($point['score'] ?? 0, 3),
            ];
        }

        return $results;
    }

    // ── Чанкинг текста ────────────────────────────────────────────────

    private function chunkText(string $text): array
    {
        // Нормализуем переносы строк
        $text = str_replace("\r\n", "\n", $text);
        $text = preg_replace('/\n{3,}/', "\n\n", $text);
        $text = trim($text);

        if (mb_strlen($text) <= $this->chunkSize) {
            return [$text];
        }

        $chunks = [];
        $offset = 0;
        $length = mb_strlen($text);

        while ($offset < $length) {
            $end = min($offset + $this->chunkSize, $length);

            if ($end < $length) {
                // Ищем хорошее место для разрыва: конец абзаца, предложения, или пробел
                $segment = mb_substr($text, $offset, $this->chunkSize);

                $breakAt = mb_strrpos($segment, "\n\n");
                if ($breakAt === false || $breakAt < $this->chunkSize * 0.3) {
                    $breakAt = mb_strrpos($segment, ". ");
                    if ($breakAt !== false) $breakAt += 2; // включаем точку и пробел
                }
                if ($breakAt === false || $breakAt < $this->chunkSize * 0.3) {
                    $breakAt = mb_strrpos($segment, " ");
                }
                if ($breakAt !== false && $breakAt >= $this->chunkSize * 0.3) {
                    $end = $offset + $breakAt;
                }
            }

            $chunk = trim(mb_substr($text, $offset, $end - $offset));
            if ($chunk) {
                $chunks[] = $chunk;
            }

            // Следующий чанк начинается с перекрытием
            $offset = $end - $this->chunkOverlap;
            if ($offset <= ($end - $this->chunkSize)) {
                $offset = $end; // защита от бесконечного цикла
            }
        }

        return $chunks;
    }

    // ── Индексация чанков в Qdrant ────────────────────────────────────

    private function indexChunks(string $collection, int $documentId, string $documentName, array $chunks): void
    {
        // Генерируем эмбеддинги батчами по 20
        $batchSize = 20;
        $points = [];
        $pointId = $documentId * 100000; // начальный ID для точек этого документа

        for ($i = 0; $i < count($chunks); $i += $batchSize) {
            $batch = array_slice($chunks, $i, $batchSize);
            $embeddings = $this->getEmbeddings($batch);

            foreach ($embeddings as $j => $embedding) {
                $points[] = [
                    'id'      => $pointId++,
                    'vector'  => $embedding,
                    'payload' => [
                        'text'          => $batch[$j],
                        'document_id'   => $documentId,
                        'document_name' => $documentName,
                        'chunk_index'   => $i + $j,
                    ],
                ];
            }
        }

        // Загружаем в Qdrant батчами по 100
        for ($i = 0; $i < count($points); $i += 100) {
            $batch = array_slice($points, $i, 100);
            $response = Http::timeout(60)->put("{$this->qdrantUrl}/collections/{$collection}/points", [
                'points' => $batch,
            ]);

            if ($response->failed()) {
                throw new \Exception("Qdrant upsert failed: " . $response->body());
            }
        }

        Log::info('Chunks indexed', [
            'collection' => $collection,
            'doc_id'     => $documentId,
            'chunks'     => count($chunks),
        ]);
    }

    // ── OpenAI Embeddings ─────────────────────────────────────────────

    private function getEmbedding(string $text): ?array
    {
        $result = $this->getEmbeddings([$text]);
        return $result[0] ?? null;
    }

    private function getEmbeddings(array $texts): array
    {
        $apiKey = env('OPENAI_API_KEY', '');
        if (!$apiKey) {
            throw new \Exception('OPENAI_API_KEY не настроен');
        }

        $response = Http::withToken($apiKey)
            ->timeout(60)
            ->post('https://api.openai.com/v1/embeddings', [
                'model' => $this->embeddingModel,
                'input' => $texts,
            ]);

        if ($response->failed()) {
            throw new \Exception('OpenAI Embeddings: ' . $response->status() . ' — ' . $response->body());
        }

        $data = $response->json('data', []);
        usort($data, fn($a, $b) => $a['index'] <=> $b['index']);

        return array_map(fn($item) => $item['embedding'], $data);
    }

    // ── Статистика ────────────────────────────────────────────────────

    public function getStats(Bot $bot): array
    {
        $kb = KnowledgeBase::where('bot_id', $bot->id)->first();
        if (!$kb) {
            return ['has_knowledge_base' => false];
        }

        $info = Http::get("{$this->qdrantUrl}/collections/{$kb->qdrant_collection}");
        $pointsCount = $info->json('result.points_count', 0);

        return [
            'has_knowledge_base' => true,
            'name'               => $kb->name,
            'collection'         => $kb->qdrant_collection,
            'documents_count'    => $kb->documents()->count(),
            'documents_ready'    => $kb->documents()->where('status', 'ready')->count(),
            'total_chunks'       => $pointsCount,
        ];
    }
}
