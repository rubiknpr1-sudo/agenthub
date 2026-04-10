<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bots', function (Blueprint $table) {
            $table->boolean('morning_enabled')->default(false);
            $table->string('morning_time', 5)->default('09:00');
            $table->string('morning_timezone', 50)->default('Europe/Moscow');
            $table->boolean('morning_tasks')->default(true);
            $table->boolean('morning_calendar')->default(true);
            $table->boolean('morning_mail')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('bots', function (Blueprint $table) {
            $table->dropColumn([
                'morning_enabled', 'morning_time', 'morning_timezone',
                'morning_tasks', 'morning_calendar', 'morning_mail',
            ]);
        });
    }
};
