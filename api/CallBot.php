<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Crypt;

class CallBot extends Model {
    protected $fillable = [
        'name','linked_bot_id',
        'llm_provider','llm_api_key','llm_model','system_prompt',
        'zadarma_key','zadarma_secret','zadarma_sip','zadarma_caller_id',
        'elevenlabs_api_key','elevenlabs_voice_id',
        'greeting_text','is_active','calls_count',
    ];
    protected $hidden = ['llm_api_key','zadarma_key','zadarma_secret','elevenlabs_api_key'];
    protected $casts = ['is_active' => 'boolean'];

    public function linkedBot()  { return $this->belongsTo(Bot::class, 'linked_bot_id'); }
    public function calls()      { return $this->hasMany(Call::class); }
    public function campaigns()  { return $this->hasMany(CallCampaign::class); }

    // Encrypt sensitive keys
    public function setLlmApiKeyAttribute($v) {
        $this->attributes['llm_api_key'] = $v ? Crypt::encryptString($v) : null;
    }
    public function getLlmApiKeyAttribute($v) {
        try { return $v ? Crypt::decryptString($v) : null; } catch (\Exception $e) { return null; }
    }
    public function setZadarmaKeyAttribute($v) {
        $this->attributes['zadarma_key'] = $v ? Crypt::encryptString($v) : null;
    }
    public function getZadarmaKeyAttribute($v) {
        try { return $v ? Crypt::decryptString($v) : null; } catch (\Exception $e) { return null; }
    }
    public function setZadarmaSecretAttribute($v) {
        $this->attributes['zadarma_secret'] = $v ? Crypt::encryptString($v) : null;
    }
    public function getZadarmaSecretAttribute($v) {
        try { return $v ? Crypt::decryptString($v) : null; } catch (\Exception $e) { return null; }
    }
    public function setElevenlabsApiKeyAttribute($v) {
        $this->attributes['elevenlabs_api_key'] = $v ? Crypt::encryptString($v) : null;
    }
    public function getElevenlabsApiKeyAttribute($v) {
        try { return $v ? Crypt::decryptString($v) : null; } catch (\Exception $e) { return null; }
    }

    /** Получить эффективный системный промпт (свой или от связанного бота) */
    public function getEffectiveSystemPrompt(): string {
        if ($this->system_prompt) return $this->system_prompt;
        if ($this->linkedBot) return $this->linkedBot->system_prompt ?? '';
        return '';
    }

    /** Получить эффективные LLM настройки */
    public function getEffectiveLlm(): array {
        if ($this->llm_api_key) {
            return [
                'provider' => $this->llm_provider,
                'api_key'  => $this->llm_api_key,
                'model'    => $this->llm_model,
            ];
        }
        if ($this->linkedBot) {
            return [
                'provider' => $this->linkedBot->llm_provider,
                'api_key'  => $this->linkedBot->llm_api_key,
                'model'    => $this->linkedBot->llm_model,
            ];
        }
        return ['provider' => 'openai', 'api_key' => null, 'model' => 'gpt-4o-mini'];
    }
}
