<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('call_campaigns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('call_bot_id')->constrained('call_bots')->cascadeOnDelete();
            $table->string('name');
            $table->string('status')->default('draft'); // draft, running, paused, completed
            $table->unsignedSmallInteger('max_concurrent')->default(3);
            $table->unsignedInteger('total_contacts')->default(0);
            $table->unsignedInteger('completed_calls')->default(0);
            $table->unsignedInteger('successful_calls')->default(0);
            $table->unsignedInteger('failed_calls')->default(0);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('call_campaigns');
    }
};
