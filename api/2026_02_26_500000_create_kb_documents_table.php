<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('kb_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('knowledge_base_id')->constrained('knowledge_bases')->cascadeOnDelete();
            $table->string('type')->default('text');       // text, pdf, url
            $table->string('name');                         // имя файла / документа
            $table->text('source')->nullable();             // URL, путь, или сам текст
            $table->string('status')->default('pending');   // pending, processing, ready, error
            $table->text('error_message')->nullable();
            $table->integer('chunks_count')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('kb_documents');
    }
};
