<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Bot;
use App\Models\KbDocument;
use App\Services\KnowledgeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class KnowledgeController extends Controller
{
    public function __construct(
        private KnowledgeService $knowledge,
    ) {}

    /**
     * GET /api/bots/{bot}/knowledge
     * Статистика базы знаний бота
     */
    public function index(Bot $bot): JsonResponse
    {
        $stats = $this->knowledge->getStats($bot);
        $documents = [];

        $kb = $bot->knowledgeBase;
        if ($kb) {
            $documents = $kb->documents()
                ->orderByDesc('created_at')
                ->get(['id', 'type', 'name', 'status', 'error_message', 'chunks_count', 'created_at']);
        }

        return response()->json([
            'stats'     => $stats,
            'documents' => $documents,
        ]);
    }

    /**
     * POST /api/bots/{bot}/knowledge/upload-text
     * Загрузить текстовый документ
     */
    public function uploadText(Request $request, Bot $bot): JsonResponse
    {
        $request->validate([
            'name' => 'required|string|max:255',
            'text' => 'required|string|min:10',
        ]);

        $kb  = $this->knowledge->getOrCreateKnowledgeBase($bot);
        $doc = $this->knowledge->uploadText($kb, $request->name, $request->text);

        return response()->json([
            'document' => $doc,
            'message'  => $doc->status === 'ready'
                ? "Документ загружен: {$doc->chunks_count} чанков"
                : "Ошибка: {$doc->error_message}",
        ], $doc->status === 'ready' ? 200 : 422);
    }

    /**
     * POST /api/bots/{bot}/knowledge/upload-file
     * Загрузить PDF файл
     */
    public function uploadFile(Request $request, Bot $bot): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|mimes:pdf,txt|max:20480', // 20MB max
        ]);

        $file     = $request->file('file');
        $fileName = $file->getClientOriginalName();
        $mime     = $file->getMimeType();

        $kb = $this->knowledge->getOrCreateKnowledgeBase($bot);

        if (str_contains($mime, 'pdf')) {
            $doc = $this->knowledge->uploadPdf($kb, $fileName, file_get_contents($file->path()));
        } else {
            // txt файл
            $text = file_get_contents($file->path());
            $doc  = $this->knowledge->uploadText($kb, $fileName, $text);
        }

        return response()->json([
            'document' => $doc,
            'message'  => $doc->status === 'ready'
                ? "Документ загружен: {$doc->chunks_count} чанков"
                : "Ошибка: {$doc->error_message}",
        ], $doc->status === 'ready' ? 200 : 422);
    }

    /**
     * DELETE /api/bots/{bot}/knowledge/documents/{document}
     * Удалить документ
     */
    public function deleteDocument(Bot $bot, int $document): JsonResponse
    {
        $kb = $bot->knowledgeBase;
        if (!$kb) {
            return response()->json(['error' => 'База знаний не найдена'], 404);
        }

        $doc = KbDocument::where('knowledge_base_id', $kb->id)->where('id', $document)->first();
        if (!$doc) {
            return response()->json(['error' => 'Документ не найден'], 404);
        }

        $this->knowledge->deleteDocument($kb, $doc);

        return response()->json(['message' => 'Документ удалён']);
    }

    /**
     * DELETE /api/bots/{bot}/knowledge
     * Удалить всю базу знаний
     */
    public function destroy(Bot $bot): JsonResponse
    {
        $kb = $bot->knowledgeBase;
        if (!$kb) {
            return response()->json(['error' => 'База знаний не найдена'], 404);
        }

        $this->knowledge->deleteQdrantCollection($kb->qdrant_collection);
        $kb->documents()->delete();
        $kb->delete();

        return response()->json(['message' => 'База знаний удалена']);
    }
}
