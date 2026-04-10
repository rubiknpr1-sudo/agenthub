<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bots', function (Blueprint $table) {
            $table->string('mail_provider')->nullable();    // yandex, mail.ru, gmail
            $table->string('mail_email')->nullable();
            $table->text('mail_password')->nullable();      // encrypted
            $table->timestamp('mail_connected_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('bots', function (Blueprint $table) {
            $table->dropColumn(['mail_provider', 'mail_email', 'mail_password', 'mail_connected_at']);
        });
    }
};
