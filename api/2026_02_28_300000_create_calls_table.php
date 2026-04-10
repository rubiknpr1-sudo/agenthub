<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('calls', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bot_id')->constrained()->cascadeOnDelete();
            $table->foreignId('call_campaign_id')->nullable()->constrained()->nullOnDelete();
            $table->string('phone');
            $table->string('contact_name')->nullable();
            $table->string('status')->default('pending'); // pending, calling, in_progress, completed, failed, no_answer, busy
            $table->string('voximplant_session_id')->nullable();
            $table->jsonb('transcript')->nullable();
            $table->integer('duration_seconds')->default(0);
            $table->string('fail_reason')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();

            $table->index(['bot_id', 'status']);
            $table->index('call_campaign_id');
            $table->index('voximplant_session_id');
        });
    }
    public function down(): void {
        Schema::dropIfExists('calls');
    }
};
