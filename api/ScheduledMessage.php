<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ScheduledMessage extends Model
{
    protected $fillable = [
        'bot_id', 'message', 'target_type', 'target_id',
        'schedule_type', 'scheduled_at', 'timezone', 'status',
        'last_sent_at', 'next_send_at', 'sent_count', 'failed_count',
    ];

    protected $casts = [
        'scheduled_at' => 'datetime',
        'last_sent_at' => 'datetime',
        'next_send_at' => 'datetime',
    ];

    public function bot()
    {
        return $this->belongsTo(Bot::class);
    }
}
