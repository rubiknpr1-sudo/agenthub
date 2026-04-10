<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;

class CallCampaign extends Model {
    protected $fillable = [
        'call_bot_id','name','status','max_concurrent',
        'total_contacts','completed_calls','successful_calls','failed_calls',
        'started_at','completed_at',
    ];
    protected $casts = [
        'started_at'   => 'datetime',
        'completed_at' => 'datetime',
    ];

    public function callBot() { return $this->belongsTo(CallBot::class); }
    public function calls()   { return $this->hasMany(Call::class); }
}
