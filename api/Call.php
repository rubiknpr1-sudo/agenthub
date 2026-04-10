<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;

class Call extends Model {
    protected $fillable = [
        'call_bot_id','call_campaign_id','phone','contact_name',
        'status','zadarma_call_id','transcript','duration_seconds',
        'fail_reason','started_at','ended_at',
    ];
    protected $casts = [
        'transcript' => 'array',
        'started_at' => 'datetime',
        'ended_at'   => 'datetime',
    ];

    public function callBot()  { return $this->belongsTo(CallBot::class); }
    public function campaign() { return $this->belongsTo(CallCampaign::class, 'call_campaign_id'); }
}
