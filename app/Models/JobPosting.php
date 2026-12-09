<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class JobPosting extends Model
{
    protected $fillable = [
        'title',
        'department',
        'location',
        'type',
        'salary_range',
        'description',
        'status',
        'blind_screening',
        'deadline',
    ];

    protected function casts(): array
    {
        return [
            'blind_screening' => 'boolean',
            'deadline' => 'date',
        ];
    }

    public function applications(): HasMany
    {
        return $this->hasMany(Application::class, 'job_posting_id');
    }

    public function interviews(): HasMany
    {
        return $this->hasMany(Interview::class, 'job_posting_id');
    }

    public function pipelineHistories(): HasMany
    {
        return $this->hasMany(PipelineStageHistory::class, 'job_posting_id');
    }
}
