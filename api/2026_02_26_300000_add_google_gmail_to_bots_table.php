<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::table('bots', function (Blueprint $table) {
            $table->boolean('google_gmail_enabled')->default(false)->after('google_tasks_enabled');
        });
    }
    public function down(): void {
        Schema::table('bots', function (Blueprint $table) {
            $table->dropColumn('google_gmail_enabled');
        });
    }
};
