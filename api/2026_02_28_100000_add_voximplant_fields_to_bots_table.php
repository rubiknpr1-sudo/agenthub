<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::table('bots', function (Blueprint $table) {
            $table->text('voximplant_account_name')->nullable();
            $table->text('voximplant_api_key')->nullable();
            $table->bigInteger('voximplant_app_id')->nullable();
            $table->bigInteger('voximplant_rule_id')->nullable();
            $table->string('voximplant_caller_id')->nullable();
            $table->string('call_greeting', 500)->nullable();
            $table->string('call_language', 10)->default('ru-RU');
        });
    }
    public function down(): void {
        Schema::table('bots', function (Blueprint $table) {
            $table->dropColumn([
                'voximplant_account_name','voximplant_api_key','voximplant_app_id',
                'voximplant_rule_id','voximplant_caller_id','call_greeting','call_language',
            ]);
        });
    }
};
