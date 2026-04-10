<?php
namespace App\Models;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class Client extends Authenticatable {
    use HasApiTokens;
    protected $fillable = ['plan_id','name','email','password','phone','is_active','role','trial_ends_at','subscription_ends_at'];
    protected $hidden = ['password'];
    protected $casts = ['is_active'=>'boolean','trial_ends_at'=>'datetime','subscription_ends_at'=>'datetime','password'=>'hashed'];

    public function plan() { return $this->belongsTo(Plan::class); }
    public function bots() { return $this->hasMany(Bot::class); }

    public function isViewer(): bool { return $this->role === 'viewer'; }
    public function isAdmin(): bool  { return $this->role === 'admin'; }
}
