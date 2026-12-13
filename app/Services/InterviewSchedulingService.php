<?php

namespace App\Services;

use App\Models\Application;
use App\Models\AuditLog;
use App\Models\Interview;
use App\Models\InterviewerAvailability;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class InterviewSchedulingService
{
    public function normalizeTime(string $time): string
    {
        return strlen(trim($time)) === 5 ? trim($time) . ':00' : trim($time);
    }

    /**
     * Validate interviewer availability, interviewer double-booking, and candidate double-booking.
     *
     * @param  array<int, int|string>  $panelUserIds
     * @return array<string, string>
     */
    public function validateNoConflicts(
        Application $application,
        string $interviewDate,
        string $startTime,
        string $endTime,
        array $panelUserIds,
        ?int $ignoreInterviewId = null
    ): array {
        $errors = [];
        $normStart = $this->normalizeTime($startTime);
        $normEnd = $this->normalizeTime($endTime);
        $dayOfWeek = Carbon::parse($interviewDate)->format('l');

        $panelUsers = User::with(['availabilities' => function ($q) use ($dayOfWeek) {
            $q->where('day_of_week', $dayOfWeek)->where('is_active', true);
        }])->whereIn('id', $panelUserIds)->get();

        // 1. Check interviewer availability windows for that day of week
        $unavailableMessages = [];
        foreach ($panelUsers as $interviewer) {
            $covers = $interviewer->availabilities->contains(
                fn (InterviewerAvailability $avail) => $avail->coversWindow($normStart, $normEnd)
            );

            if (! $covers) {
                $windows = $interviewer->availabilities->map(fn ($a) => $a->formattedWindow())->implode(', ');
                $windowNote = $windows !== '' ? "Available on {$dayOfWeek}: {$windows}" : "No availability set for {$dayOfWeek}";
                $unavailableMessages[] = "{$interviewer->name} is unavailable for " . substr($normStart, 0, 5) . '-' . substr($normEnd, 0, 5) . " ({$windowNote}).";
            }
        }

        if (! empty($unavailableMessages)) {
            $errors['panel_members'] = implode(' ', $unavailableMessages);
        }

        // 2. Check interviewer double-booking across active interviews on the same date
        $interviewerConflicts = Interview::query()
            ->active()
            ->whereDate('interview_date', $interviewDate)
            ->overlappingTime($normStart, $normEnd)
            ->when($ignoreInterviewId !== null, fn ($q) => $q->where('id', '!=', $ignoreInterviewId))
            ->whereHas('panelMembers', fn ($q) => $q->whereIn('users.id', $panelUserIds))
            ->with('panelMembers')
            ->get();

        if ($interviewerConflicts->isNotEmpty()) {
            $conflictDetails = [];
            foreach ($interviewerConflicts as $conflict) {
                $busyNames = $conflict->panelMembers
                    ->whereIn('id', array_map('intval', $panelUserIds))
                    ->pluck('name')
                    ->implode(', ');
                $conflictDetails[] = "{$busyNames} already booked on {$interviewDate} ({$conflict->formattedSlot()}) for Interview #{$conflict->id}";
            }
            $msg = 'Interviewer double-booking detected: ' . implode('; ', $conflictDetails) . '.';
            $errors['panel_members'] = isset($errors['panel_members'])
                ? $errors['panel_members'] . ' ' . $msg
                : $msg;
        }

        // 3. Check candidate double-booking (same application OR same candidate email across postings)
        $candidateConflict = Interview::query()
            ->active()
            ->whereDate('interview_date', $interviewDate)
            ->overlappingTime($normStart, $normEnd)
            ->when($ignoreInterviewId !== null, fn ($q) => $q->where('id', '!=', $ignoreInterviewId))
            ->where(function ($q) use ($application) {
                $q->where('application_id', $application->id)
                    ->orWhereHas('application', fn ($aq) => $aq->where('email', $application->email));
            })
            ->with('jobPosting')
            ->first();

        if ($candidateConflict !== null) {
            $jobTitle = $candidateConflict->jobPosting?->title ?? 'another role';
            $errors['interview_date'] = "Candidate double-booking detected: {$application->displayCandidateName()} already has an active interview on {$interviewDate} ({$candidateConflict->formattedSlot()}) for {$jobTitle}.";
        }

        return $errors;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function schedule(Application $application, array $data, User $actor): Interview
    {
        return DB::transaction(function () use ($application, $data, $actor) {
            $interview = Interview::create([
                'application_id' => $application->id,
                'job_posting_id' => $application->job_posting_id,
                'scheduled_by' => $actor->id,
                'round_name' => $data['round_name'],
                'interview_date' => $data['interview_date'],
                'start_time' => $this->normalizeTime($data['start_time']),
                'end_time' => $this->normalizeTime($data['end_time']),
                'mode' => $data['mode'],
                'location_or_link' => $data['location_or_link'],
                'status' => 'Scheduled',
                'notes' => $data['notes'] ?? null,
            ]);

            $panelSync = [];
            foreach ($data['panel_members'] as $index => $userId) {
                $panelSync[(int) $userId] = [
                    'role_in_panel' => $index === 0 ? 'Lead Interviewer' : 'Panelist',
                ];
            }
            $interview->panelMembers()->sync($panelSync);

            AuditLog::create([
                'user_id' => $actor->id,
                'actor_name' => $actor->name,
                'actor_role' => $actor->role,
                'action' => 'Interview Scheduled',
                'target_type' => 'Interview',
                'target_id' => $interview->id,
                'old_value' => null,
                'new_value' => "{$interview->round_name} on {$data['interview_date']} ({$interview->formattedSlot()}) via {$interview->mode}",
            ]);

            return $interview->load(['application', 'jobPosting', 'panelMembers']);
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function reschedule(Interview $interview, array $data, User $actor): Interview
    {
        return DB::transaction(function () use ($interview, $data, $actor) {
            $oldSlot = "{$interview->interview_date->format('Y-m-d')} ({$interview->formattedSlot()})";

            $interview->update([
                'round_name' => $data['round_name'],
                'interview_date' => $data['interview_date'],
                'start_time' => $this->normalizeTime($data['start_time']),
                'end_time' => $this->normalizeTime($data['end_time']),
                'mode' => $data['mode'],
                'location_or_link' => $data['location_or_link'],
                'status' => 'Rescheduled',
                'notes' => $data['notes'] ?? $interview->notes,
            ]);

            $panelSync = [];
            foreach ($data['panel_members'] as $index => $userId) {
                $panelSync[(int) $userId] = [
                    'role_in_panel' => $index === 0 ? 'Lead Interviewer' : 'Panelist',
                ];
            }
            $interview->panelMembers()->sync($panelSync);

            AuditLog::create([
                'user_id' => $actor->id,
                'actor_name' => $actor->name,
                'actor_role' => $actor->role,
                'action' => 'Interview Rescheduled',
                'target_type' => 'Interview',
                'target_id' => $interview->id,
                'old_value' => $oldSlot,
                'new_value' => "{$data['interview_date']} ({$interview->formattedSlot()})",
            ]);

            return $interview->fresh(['application', 'jobPosting', 'panelMembers']);
        });
    }

    public function cancel(Interview $interview, string $reason, User $actor): Interview
    {
        return DB::transaction(function () use ($interview, $reason, $actor) {
            $oldStatus = $interview->status;

            $interview->update([
                'status' => 'Cancelled',
                'cancel_reason' => $reason,
            ]);

            AuditLog::create([
                'user_id' => $actor->id,
                'actor_name' => $actor->name,
                'actor_role' => $actor->role,
                'action' => 'Interview Cancelled',
                'target_type' => 'Interview',
                'target_id' => $interview->id,
                'old_value' => $oldStatus,
                'new_value' => "Cancelled: {$reason}",
            ]);

            return $interview->fresh();
        });
    }
}
