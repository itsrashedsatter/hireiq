@extends('layouts.app')

@section('title', 'Interview Details')

@section('content')
<div class="page-header">
    <div>
        <h1>Interview #{{ $interview->id }}: {{ $interview->round_name }}</h1>
        <p class="subtitle">
            Candidate: <strong>{{ $interview->application?->displayCandidateName() }}</strong> &bull;
            Role: {{ $interview->jobPosting?->title }}
        </p>
    </div>
    <div class="actions-row">
        <a href="{{ route('interviews.index') }}" class="btn btn-secondary">&larr; Back to Calendar</a>
    </div>
</div>

<div class="grid-2">
    <div class="panel">
        <h3 style="margin-top:0;">Schedule Overview</h3>
        <p><strong>Status:</strong> <span class="badge badge-{{ strtolower($interview->status) }}">{{ $interview->status }}</span></p>
        <p><strong>Date:</strong> {{ $interview->interview_date->format('l, d M Y') }}</p>
        <p><strong>Time Slot:</strong> {{ $interview->formattedSlot() }}</p>
        <p><strong>Mode:</strong> <span class="badge badge-{{ strtolower($interview->mode) }}">{{ $interview->mode }}</span></p>
        <p><strong>Location / Meeting Link:</strong> {{ $interview->location_or_link }}</p>
        <p><strong>Scheduled By:</strong> {{ $interview->scheduler?->name ?? 'System' }}</p>
        <p><strong>Panel Members:</strong> {{ $interview->panelMembers->pluck('name')->implode(', ') }}</p>
        @if($interview->notes)
            <p><strong>Notes:</strong> {{ $interview->notes }}</p>
        @endif
        @if($interview->cancel_reason)
            <div class="alert alert-error" style="margin-top:12px;">
                <strong>Cancellation Reason:</strong> {{ $interview->cancel_reason }}
            </div>
        @endif
    </div>

    @if($interview->isActive())
        <div class="panel">
            <h3 style="margin-top:0;">Reschedule Interview</h3>
            <p class="subtitle" style="margin-bottom:12px;">Re-checks interviewer availability and double-booking constraints.</p>

            <form method="POST" action="{{ route('interviews.reschedule', $interview) }}">
                @csrf
                @method('PATCH')

                <div class="grid-2">
                    <label class="field-label">
                        Round Name *
                        <input type="text" name="round_name" value="{{ old('round_name', $interview->round_name) }}" required>
                    </label>

                    <label class="field-label">
                        Mode *
                        <select name="mode" required>
                            @foreach($modes as $mode)
                                <option value="{{ $mode }}" {{ old('mode', $interview->mode) === $mode ? 'selected' : '' }}>{{ $mode }}</option>
                            @endforeach
                        </select>
                    </label>

                    <label class="field-label">
                        New Date *
                        <input type="date" name="interview_date" value="{{ old('interview_date', $interview->interview_date->format('Y-m-d')) }}" required>
                    </label>

                    <label class="field-label">
                        Location / Link *
                        <input type="text" name="location_or_link" value="{{ old('location_or_link', $interview->location_or_link) }}" required>
                    </label>

                    <label class="field-label">
                        Start Time *
                        <input type="time" name="start_time" value="{{ old('start_time', substr($interview->start_time, 0, 5)) }}" required>
                    </label>

                    <label class="field-label">
                        End Time *
                        <input type="time" name="end_time" value="{{ old('end_time', substr($interview->end_time, 0, 5)) }}" required>
                    </label>
                </div>

                <div style="margin-bottom:12px;">
                    <strong style="font-size:0.86rem;">Panel Members *</strong>
                    <div class="checkbox-list">
                        @php $assignedIds = $interview->panelMembers->pluck('id')->all(); @endphp
                        @foreach($interviewers as $person)
                            @php
                                $selectedIds = old('panel_members', $assignedIds);
                                $checked = in_array((string) $person->id, array_map('strval', $selectedIds), true);
                            @endphp
                            <label class="checkbox-item">
                                <input type="checkbox" name="panel_members[]" value="{{ $person->id }}" {{ $checked ? 'checked' : '' }}>
                                <span>{{ $person->name }}</span>
                            </label>
                        @endforeach
                    </div>
                </div>

                <label class="field-label">
                    Notes
                    <textarea name="notes" rows="2">{{ old('notes', $interview->notes) }}</textarea>
                </label>

                <button type="submit" class="btn btn-warning">Confirm Reschedule</button>
            </form>

            <hr style="margin:20px 0; border:0; border-top:1px solid #e2e8f0;">

            <h3 style="margin-top:0;">Cancel Interview</h3>
            <form method="POST" action="{{ route('interviews.cancel', $interview) }}">
                @csrf
                @method('PATCH')
                <label class="field-label">
                    Cancellation Reason *
                    <input type="text" name="cancel_reason" placeholder="e.g. Candidate withdrew or panel unavailable" required>
                </label>
                <button type="submit" class="btn btn-danger">Cancel Interview</button>
            </form>
        </div>
    @else
        <div class="panel">
            <h3 style="margin-top:0;">Actions Locked</h3>
            <p class="subtitle">This interview is marked as <strong>{{ $interview->status }}</strong> and cannot be rescheduled.</p>
        </div>
    @endif
</div>
@endsection
