<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('scheduled_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bot_id')->constrained()->cascadeOnDelete();
            $table->text('message');
            $table->string('target_type')->default('all'); // all | user
            $table->string('target_id')->nullable();       // telegram_user_id when target_type=user
            $table->string('schedule_type')->default('once'); // once | daily | weekly
            $table->timestamp('scheduled_at');
            $table->string('timezone')->default('Europe/Moscow');
            $table->string('status')->default('active'); // active | paused | completed | failed
            $table->timestamp('last_sent_at')->nullable();
            $table->timestamp('next_send_at')->nullable();
            $table->integer('sent_count')->default(0);
            $table->integer('failed_count')->default(0);
            $table->timestamps();
        });

        // Group chat support
        Schema::table('chat_logs', function (Blueprint $table) {
            $table->string('chat_type')->default('private')->after('telegram_username'); // private | group | supergroup
            $table->string('chat_title')->nullable()->after('chat_type'); // group title
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('scheduled_messages');
        Schema::table('chat_logs', function (Blueprint $table) {
            $table->dropColumn(['chat_type', 'chat_title']);
        });
    }
};
