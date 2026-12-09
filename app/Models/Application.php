<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Application extends Model
{
    public const PIPELINE_STAGES = [
        'Applied',
        'Screening',
        'Interview',
        'Offer',
        'Hired',
        'Rejected',
    ];

    /**
     * Enforced state transition rules for Kanban pipeline movements.
     *
     * @var array<string, list<string>>
     */
    public const ALLOWED_TRANSITIONS = [
        'Applied' => ['Screening', 'Rejected'],
        'Screening' => ['Applied', 'Interview', 'Rejected'],
        'Shortlisted' => ['Interview', 'Offer', 'Rejected'],
        'Interview' => ['Screening', 'Offer', 'Rejected'],
        'Offer' => ['Interview', 'Hired', 'Rejected'],
        'Hired' => [],
        'Rejected' => ['Screening'],
    ];

    protected $fillable = [
        'job_posting_id',
        'candidate_name',
        'email',
        'phone',
        'gender',
        'age',
        'photo_path',
        'resume_path',
        'cover_letter',
        'status',
        'identity_revealed',
    ];

    protected function casts(): array
    {
        return [
            'identity_revealed' => 'boolean',
            'age' => 'integer',
        ];
    }

    public function jobPosting(): BelongsTo
    {
        return $this->belongsTo(JobPosting::class, 'job_posting_id');
    }

    public function stageHistories(): HasMany
    {
        return $this->hasMany(PipelineStageHistory::class, 'application_id')->orderByDesc('moved_at')->orderByDesc('id');
    }

    public function interviews(): HasMany
    {
        return $this->hasMany(Interview::class, 'application_id')->orderBy('interview_date')->orderBy('start_time');
    }

    public function canTransitionTo(string $targetStage): bool
    {
        $allowed = self::ALLOWED_TRANSITIONS[$this->status] ?? [];

        return in_array($targetStage, $allowed, true);
    }

    /**
     * @return list<string>
     */
    public function allowedNextStages(): array
    {
        return self::ALLOWED_TRANSITIONS[$this->status] ?? [];
    }

    public function isIdentityHidden(): bool
    {
        return (bool) ($this->jobPosting?->blind_screening && ! $this->identity_revealed);
    }

    public function displayCandidateName(): string
    {
        if ($this->isIdentityHidden()) {
            return 'Candidate #' . $this->id;
        }

        return $this->candidate_name;
    }

    public function displayContactSummary(): string
    {
        if ($this->isIdentityHidden()) {
            return 'Hidden (Blind Screening Active)';
        }

        return "{$this->email} • {$this->phone}";
    }
}
