@extends('layouts.app')

@section('title', 'Interview Scheduling & Calendar')

@section('content')
<div class="page-header">
    <div>
        <h1>Interview Scheduling &amp; Conflict Detection — F9</h1>
        <p class="subtitle">Schedule interviews using panel availability, prevent interviewer or candidate double-booking, and inspect monthly/weekly calendars.</p>
    </div>
    <div class="actions-row">
        <a href="{{ route('pipeline.index') }}" class="btn btn-outline">&larr; Kanban Pipeline (F8)</a>
    </div>
</div>

<!-- Summary Metrics -->
<div class="metrics-grid">
    <div class="metric-card">
        <div class="metric-label">Scheduled</div>
        <div class="metric-value" style="color:#1d4ed8;">{{ $metrics['scheduled'] }}</div>
    </div>
    <div class="metric-card">
        <div class="metric-label">Rescheduled</div>
        <div class="metric-value" style="color:#d97706;">{{ $metrics['rescheduled'] }}</div>
    </div>
    <div class="metric-card">
        <div class="metric-label">Today's Interviews</div>
        <div class="metric-value" style="color:#15803d;">{{ $metrics['today'] }}</div>
    </div>
    <div class="metric-card">
        <div class="metric-label">Cancelled</div>
        <div class="metric-value" style="color:#dc2626;">{{ $metrics['cancelled'] }}</div>
    </div>
</div>

<!-- Calendar Navigation & View Switcher -->
<div class="panel">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
        <div>
            <strong style="font-size:1.15rem;">
                @if($viewMode === 'week')
                    Week of {{ $rangeStart->format('d M Y') }} &ndash; {{ $rangeEnd->format('d M Y') }}
                @elseif($viewMode === 'list')
                    All Scheduled &amp; Past Interviews
                @else
                    {{ $anchorDate->format('F Y') }}
                @endif
            </strong>
        </div>

        <div class="actions-row">
            @if($viewMode !== 'list')
                <a href="{{ route('interviews.index', ['view' => $viewMode, 'date' => $prevDate]) }}" class="btn btn-sm btn-outline">&larr; Prev</a>
                <a href="{{ route('interviews.index', ['view' => $viewMode, 'date' => now()->toDateString()]) }}" class="btn btn-sm btn-outline">Today</a>
                <a href="{{ route('interviews.index', ['view' => $viewMode, 'date' => $nextDate]) }}" class="btn btn-sm btn-outline">Next &rarr;</a>
            @endif

            <a href="{{ route('interviews.index', ['view' => 'month', 'date' => $anchorDate->toDateString()]) }}"
               class="btn btn-sm {{ $viewMode === 'month' ? '' : 'btn-secondary' }}">Monthly</a>
            <a href="{{ route('interviews.index', ['view' => 'week', 'date' => $anchorDate->toDateString()]) }}"
               class="btn btn-sm {{ $viewMode === 'week' ? '' : 'btn-secondary' }}">Weekly</a>
            <a href="{{ route('interviews.index', ['view' => 'list']) }}"
               class="btn btn-sm {{ $viewMode === 'list' ? '' : 'btn-secondary' }}">List View</a>
        </div>
    </div>

    @if($viewMode === 'list')
        <table>
            <thead>
                <tr>
                    <th>Date &amp; Slot</th>
                    <th>Candidate &amp; Role</th>
                    <th>Round &amp; Mode</th>
                    <th>Panel Members</th>
                    <th>Status</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody>
                @forelse($interviews as $iv)
                    <tr>
                        <td>
                            <strong>{{ $iv->interview_date->format('d M Y') }}</strong><br>
                            <small>{{ $iv->formattedSlot() }}</small>
                        </td>
                        <td>
                            <strong>{{ $iv->application?->displayCandidateName() }}</strong><br>
                            <small>{{ $iv->jobPosting?->title }}</small>
                        </td>
                        <td>
                            {{ $iv->round_name }}<br>
                            <span class="badge badge-{{ strtolower($iv->mode) }}">{{ $iv->mode }}</span>
                        </td>
                        <td>{{ $iv->panelMembers->pluck('name')->implode(', ') }}</td>
                        <td><span class="badge badge-{{ strtolower($iv->status) }}">{{ $iv->status }}</span></td>
                        <td><a href="{{ route('interviews.show', $iv) }}" class="btn btn-sm btn-outline">Manage</a></td>
                    </tr>
                @empty
                    <tr><td colspan="6" style="text-align:center; color:#64748b;">No interviews scheduled yet.</td></tr>
                @endforelse
            </tbody>
        </table>
    @else
        <div class="calendar-grid">
            @foreach(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as $weekday)
                <div class="calendar-weekday">{{ $weekday }}</div>
            @endforeach

            @foreach($calendarDays as $day)
                <div class="calendar-cell {{ !$day['inCurrentMonth'] && $viewMode === 'month' ? 'outside-month' : '' }} {{ $day['isToday'] ? 'is-today' : '' }}">
                    <div class="calendar-date-num">
                        {{ $day['date']->format('d M') }}
                    </div>

                    @foreach($day['interviews'] as $iv)
                        <a href="{{ route('interviews.show', $iv) }}"
                           class="calendar-event status-{{ strtolower($iv->status) }}">
                            <strong>{{ substr($iv->start_time, 0, 5) }}</strong>
                            {{ $iv->application?->displayCandidateName() }}
                            <div style="font-size:0.68rem;">
                                {{ $iv->round_name }} ({{ $iv->mode }})
                            </div>
                        </a>
                    @endforeach
                </div>
            @endforeach
        </div>
    @endif
</div>

<!-- Schedule New Interview & Manage Availability -->
<div class="grid-2">
    <!-- Schedule Form -->
    <div class="panel">
        <h2 style="margin-top:0;">Schedule Interview</h2>
        <p class="subtitle" style="margin-bottom:14px;">Automatically validates interviewer availability and blocks double-booking for both interviewers and candidates.</p>

        <form method="POST" action="{{ route('interviews.store') }}">
            @csrf
            <label class="field-label">
                Candidate Application *
                <select name="application_id" required>
                    <option value="">-- Select Candidate --</option>
                    @foreach($applications as $app)
                        <option value="{{ $app->id }}" {{ (string) old('application_id') === (string) $app->id ? 'selected' : '' }}>
                            #{{ $app->id }} {{ $app->displayCandidateName() }} &mdash; {{ $app->jobPosting?->title }} [{{ $app->status }}]
                        </option>
                    @endforeach
                </select>
            </label>

            <div class="grid-2">
                <label class="field-label">
                    Interview Round *
                    <input type="text" name="round_name" value="{{ old('round_name', 'Technical Round 1') }}" required>
                </label>

                <label class="field-label">
                    Interview Mode *
                    <select name="mode" required>
                        @foreach($modes as $mode)
                            <option value="{{ $mode }}" {{ old('mode') === $mode ? 'selected' : '' }}>{{ $mode }}</option>
                        @endforeach
                    </select>
                </label>

                <label class="field-label">
                    Interview Date *
                    <input type="date" name="interview_date" value="{{ old('interview_date', now()->addDays(2)->toDateString()) }}" required>
                </label>

                <label class="field-label">
                    Meeting Link / Room *
                    <input type="text" name="location_or_link" value="{{ old('location_or_link', 'https://meet.google.com/hireiq-panel') }}" required>
                </label>

                <label class="field-label">
                    Start Time *
                    <input type="time" name="start_time" value="{{ old('start_time', '10:00') }}" required>
                </label>

                <label class="field-label">
                    End Time *
                    <input type="time" name="end_time" value="{{ old('end_time', '11:00') }}" required>
                </label>
            </div>

            <div style="margin-bottom:14px;">
                <strong style="font-size:0.88rem;">Select Panel Members (must be available on selected day/slot) *</strong>
                <div class="checkbox-list">
                    @foreach($interviewers as $person)
                        @php
                            $oldPanel = old('panel_members', []);
                            $checked = in_array((string) $person->id, array_map('strval', $oldPanel), true);
                        @endphp
                        <label class="checkbox-item">
                            <input type="checkbox" name="panel_members[]" value="{{ $person->id }}" {{ $checked ? 'checked' : '' }}>
                            <div>
                                <div><strong>{{ $person->name }}</strong></div>
                                <div style="font-size:0.74rem; color:#475569;">
                                    @if($person->availabilities->isNotEmpty())
                                        {{ $person->availabilities->map(fn($a) => substr($a->day_of_week, 0, 3) . ' ' . $a->formattedWindow())->implode(', ') }}
                                    @else
                                        No availability set
                                    @endif
                                </div>
                            </div>
                        </label>
                    @endforeach
                </div>
            </div>

            <label class="field-label">
                Notes / Instructions (Optional)
                <textarea name="notes" rows="2">{{ old('notes') }}</textarea>
            </label>

            <button type="submit" class="btn">Schedule Interview</button>
        </form>
    </div>

    <!-- Interviewer Availability Manager -->
    <div class="panel">
        <h2 style="margin-top:0;">Interviewer Availability Windows</h2>
        <p class="subtitle" style="margin-bottom:14px;">Define when panel members are free each week. Conflicts or unconfigured days will block scheduling.</p>

        <form method="POST" action="{{ route('availabilities.store') }}" style="margin-bottom:16px;">
            @csrf
            <div class="grid-2">
                <label class="field-label">
                    Interviewer
                    <select name="user_id" required>
                        @foreach($interviewers as $person)
                            <option value="{{ $person->id }}">{{ $person->name }}</option>
                        @endforeach
                    </select>
                </label>

                <label class="field-label">
                    Day of Week
                    <select name="day_of_week" required>
                        @foreach($daysOfWeek as $dayName)
                            <option value="{{ $dayName }}">{{ $dayName }}</option>
                        @endforeach
                    </select>
                </label>

                <label class="field-label">
                    Available From
                    <input type="time" name="start_time" value="09:00" required>
                </label>

                <label class="field-label">
                    Available Until
                    <input type="time" name="end_time" value="17:00" required>
                </label>
            </div>
            <button type="submit" class="btn btn-sm btn-outline">+ Add Availability Window</button>
        </form>

        <table>
            <thead>
                <tr>
                    <th>Interviewer</th>
                    <th>Day</th>
                    <th>Window</th>
                    <th></th>
                </tr>
            </thead>
            <tbody>
                @foreach($interviewers as $person)
                    @foreach($person->availabilities as $slot)
                        <tr>
                            <td>{{ $person->name }}</td>
                            <td>{{ $slot->day_of_week }}</td>
                            <td>{{ $slot->formattedWindow() }}</td>
                            <td>
                                <form method="POST" action="{{ route('availabilities.destroy', $slot) }}" style="margin:0;">
                                    @csrf
                                    @method('DELETE')
                                    <button type="submit" class="btn btn-sm btn-danger">Remove</button>
                                </form>
                            </td>
                        </tr>
                    @endforeach
                @endforeach
            </tbody>
        </table>
    </div>
</div>
@endsection
