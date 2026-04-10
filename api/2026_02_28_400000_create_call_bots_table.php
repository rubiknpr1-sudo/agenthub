<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('call_bots', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->foreignId('linked_bot_id')->nullable()->constrained('bots')->nullOnDelete();
            $table->string('llm_provider')->default('openai');
            $table->text('llm_api_key')->nullable();
            $table->string('llm_model')->default('gpt-4o-mini');
            $table->text('system_prompt')->nullable();
            $table->text('zadarma_key')->nullable();
            $table->text('zadarma_secret')->nullable();
            $table->string('zadarma_sip')->nullable();
            $table->string('zadarma_caller_id')->nullable();
            $table->text('elevenlabs_api_key')->nullable();
            $table->string('elevenlabs_voice_id')->nullable();
            $table->text('greeting_text')->nullable();
            $table->boolean('is_active')->default(false);
            $table->unsignedInteger('calls_count')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('call_bots');
    }
};
