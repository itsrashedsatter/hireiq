<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Application extends Model
{
    protected $fillable = [
        'job_posting_id', 'candidate_name', 'email', 'phone',
        'gender', 'age', 'photo_path', 'resume_path',
        'cover_letter', 'status', 'identity_revealed'
    ];

    public function jobPosting()
    {
        return $this->belongsTo(JobPosting::class);
    }
}