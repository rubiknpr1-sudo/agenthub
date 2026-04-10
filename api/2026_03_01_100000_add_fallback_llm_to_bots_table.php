<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bots', function (Blueprint $table) {
            $table->string('fallback_llm_provider')->nullable()->after('llm_model');
            $table->text('fallback_llm_api_key')->nullable()->after('fallback_llm_provider');
            $table->string('fallback_llm_model')->nullable()->after('fallback_llm_api_key');
        });
    }

    public function down(): void
    {
        Schema::table('bots', function (Blueprint $table) {
            $table->dropColumn(['fallback_llm_provider', 'fallback_llm_api_key', 'fallback_llm_model']);
        });
    }
};
