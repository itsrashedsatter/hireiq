<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Interview extends Model
{
    public const MODES = [
        'Online',
        'In-Person',
        'Phone',
    ];

    public const STATUSES = [
        'Scheduled',
        'Rescheduled',
        'Completed',
        'Cancelled',
    ];

    public const ACTIVE_STATUSES = [
        'Scheduled',
        'Rescheduled',
    ];

    protected $fillable = [
        'application_id',
        'job_posting_id',
        'scheduled_by',
        'round_name',
        'interview_date',
        'start_time',
        'end_time',
        'mode',
        'location_or_link',
        'status',
        'notes',
        'cancel_reason',
    ];

    protected function casts(): array
    {
        return [
            'interview_date' => 'date',
        ];
    }

    public function application(): BelongsTo
    {
        return $this->belongsTo(Application::class, 'application_id');
    }

    public function jobPosting(): BelongsTo
    {
        return $this->belongsTo(JobPosting::class, 'job_posting_id');
    }

    public function scheduler(): BelongsTo
    {
        return $this->belongsTo(User::class, 'scheduled_by');
    }

    public function panelMembers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'interview_panel_members')
            ->withPivot('role_in_panel')
            ->withTimestamps();
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->whereIn('status', self::ACTIVE_STATUSES);
    }

    public function scopeOverlappingTime(Builder $query, string $startTime, string $endTime): Builder
    {
        $normStart = strlen($startTime) === 5 ? "{$startTime}:00" : $startTime;
        $normEnd = strlen($endTime) === 5 ? "{$endTime}:00" : $endTime;

        return $query->where('start_time', '<', $normEnd)
            ->where('end_time', '>', $normStart);
    }

    public function formattedSlot(): string
    {
        return substr((string) $this->start_time, 0, 5) . ' - ' . substr((string) $this->end_time, 0, 5);
    }

    public function isActive(): bool
    {
        return in_array($this->status, self::ACTIVE_STATUSES, true);
    }
}
