<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('calls', function (Blueprint $table) {
            $table->id();
            $table->foreignId('call_bot_id')->constrained('call_bots')->cascadeOnDelete();
            $table->foreignId('call_campaign_id')->nullable()->constrained('call_campaigns')->nullOnDelete();
            $table->string('phone');
            $table->string('contact_name')->nullable();
            $table->string('status')->default('pending'); // pending, calling, in_progress, completed, failed, no_answer, busy
            $table->string('zadarma_call_id')->nullable();
            $table->jsonb('transcript')->nullable();
            $table->unsignedInteger('duration_seconds')->default(0);
            $table->text('fail_reason')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('calls');
    }
};
