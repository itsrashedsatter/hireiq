<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InterviewerAvailability extends Model
{
    public const DAYS_OF_WEEK = [
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
        'Sunday',
    ];

    protected $fillable = [
        'user_id',
        'day_of_week',
        'start_time',
        'end_time',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    public function coversWindow(string $startTime, string $endTime): bool
    {
        $availStart = substr((string) $this->start_time, 0, 5);
        $availEnd = substr((string) $this->end_time, 0, 5);
        $reqStart = substr($startTime, 0, 5);
        $reqEnd = substr($endTime, 0, 5);

        return $availStart <= $reqStart && $availEnd >= $reqEnd;
    }

    public function formattedWindow(): string
    {
        return substr((string) $this->start_time, 0, 5) . ' - ' . substr((string) $this->end_time, 0, 5);
    }
}
