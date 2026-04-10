<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Crypt;

class Bot extends Model {
    protected $fillable = [
        'name','system_prompt','telegram_token',
        'llm_provider','llm_api_key','llm_model','is_active','messages_used',
        'fallback_llm_provider','fallback_llm_api_key','fallback_llm_model',
        'google_access_token','google_refresh_token','google_token_expires_at',
        'google_email','google_calendar_enabled','google_drive_enabled',
        'google_docs_enabled','google_sheets_enabled','google_tasks_enabled',
        'google_gmail_enabled',
        'mail_provider','mail_email','mail_password','mail_connected_at',
        'elevenlabs_api_key','elevenlabs_voice_id',
        'morning_enabled','morning_time','morning_timezone',
        'morning_tasks','morning_calendar','morning_mail',
        'subscription_enabled','subscription_start','subscription_end',
    ];
    protected $hidden = ['llm_api_key','fallback_llm_api_key','mail_password','elevenlabs_api_key'];
    protected $casts = [
        'is_active'=>'boolean',
        'morning_enabled'=>'boolean',
        'morning_tasks'=>'boolean',
        'morning_calendar'=>'boolean',
        'morning_mail'=>'boolean',
        'subscription_enabled'=>'boolean',
        'subscription_start'=>'date',
        'subscription_end'=>'date',
    ];

    public function knowledgeBase() { return $this->hasOne(KnowledgeBase::class); }

    public function setLlmApiKeyAttribute($value) {
        $this->attributes['llm_api_key'] = $value ? Crypt::encryptString($value) : null;
    }
    public function getLlmApiKeyAttribute($value) {
        try { return $value ? Crypt::decryptString($value) : null; }
        catch (\Exception $e) { return null; }
    }

    public function setMailPasswordAttribute($value) {
        $this->attributes['mail_password'] = $value ? Crypt::encryptString($value) : null;
    }
    public function getMailPasswordAttribute($value) {
        try { return $value ? Crypt::decryptString($value) : null; }
        catch (\Exception $e) { return null; }
    }

    public function setFallbackLlmApiKeyAttribute($value) {
        $this->attributes['fallback_llm_api_key'] = $value ? Crypt::encryptString($value) : null;
    }
    public function getFallbackLlmApiKeyAttribute($value) {
        try { return $value ? Crypt::decryptString($value) : null; }
        catch (\Exception $e) { return null; }
    }

    public function setElevenlabsApiKeyAttribute($value) {
        $this->attributes['elevenlabs_api_key'] = $value ? Crypt::encryptString($value) : null;
    }
    public function getElevenlabsApiKeyAttribute($value) {
        try { return $value ? Crypt::decryptString($value) : null; }
        catch (\Exception $e) { return null; }
    }
}
