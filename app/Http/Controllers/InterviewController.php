<?php

namespace App\Http\Controllers;

use App\Http\Requests\RescheduleInterviewRequest;
use App\Http\Requests\ScheduleInterviewRequest;
use App\Models\Application;
use App\Models\Interview;
use App\Models\InterviewerAvailability;
use App\Models\User;
use App\Services\InterviewSchedulingService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class InterviewController extends Controller
{
    public function index(Request $request): View
    {
        $viewMode = in_array($request->query('view'), ['month', 'week', 'list'], true)
            ? $request->query('view')
            : 'month';

        $anchorDate = $request->filled('date')
            ? Carbon::parse($request->query('date'))
            : Carbon::today();

        if ($viewMode === 'week') {
            $rangeStart = $anchorDate->copy()->startOfWeek(Carbon::MONDAY);
            $rangeEnd = $anchorDate->copy()->endOfWeek(Carbon::SUNDAY);
            $prevDate = $anchorDate->copy()->subWeek()->toDateString();
            $nextDate = $anchorDate->copy()->addWeek()->toDateString();
        } else {
            $monthStart = $anchorDate->copy()->startOfMonth();
            $monthEnd = $anchorDate->copy()->endOfMonth();
            $rangeStart = $monthStart->copy()->startOfWeek(Carbon::MONDAY);
            $rangeEnd = $monthEnd->copy()->endOfWeek(Carbon::SUNDAY);
            $prevDate = $anchorDate->copy()->subMonth()->toDateString();
            $nextDate = $anchorDate->copy()->addMonth()->toDateString();
        }

        $interviews = Interview::with(['application.jobPosting', 'panelMembers', 'scheduler'])
            ->when($viewMode !== 'list', function ($q) use ($rangeStart, $rangeEnd) {
                $q->whereDate('interview_date', '>=', $rangeStart->toDateString())
                    ->whereDate('interview_date', '<=', $rangeEnd->toDateString());
            })
            ->orderBy('interview_date')
            ->orderBy('start_time')
            ->get();

        $interviewsByDate = $interviews->groupBy(fn (Interview $iv) => $iv->interview_date->toDateString());

        $calendarDays = [];
        $cursor = $rangeStart->copy();
        while ($cursor->lte($rangeEnd)) {
            $dateKey = $cursor->toDateString();
            $calendarDays[] = [
                'date' => $cursor->copy(),
                'dateKey' => $dateKey,
                'inCurrentMonth' => $cursor->month === $anchorDate->month,
                'isToday' => $cursor->isToday(),
                'interviews' => $interviewsByDate->get($dateKey, collect()),
            ];
            $cursor->addDay();
        }

        $applications = Application::with('jobPosting')
            ->whereNotIn('status', ['Hired', 'Rejected'])
            ->orderBy('candidate_name')
            ->get();

        $interviewers = User::with(['availabilities' => fn ($q) => $q->orderBy('day_of_week')->orderBy('start_time')])
            ->whereIn('role', ['interviewer', 'recruiter', 'hr_manager', 'hiring_manager', 'admin'])
            ->orderBy('name')
            ->get();

        $metrics = [
            'scheduled' => Interview::where('status', 'Scheduled')->count(),
            'rescheduled' => Interview::where('status', 'Rescheduled')->count(),
            'cancelled' => Interview::where('status', 'Cancelled')->count(),
            'today' => Interview::active()->whereDate('interview_date', Carbon::today()->toDateString())->count(),
        ];

        return view('interviews.index', [
            'viewMode' => $viewMode,
            'anchorDate' => $anchorDate,
            'rangeStart' => $rangeStart,
            'rangeEnd' => $rangeEnd,
            'prevDate' => $prevDate,
            'nextDate' => $nextDate,
            'calendarDays' => $calendarDays,
            'interviews' => $interviews,
            'applications' => $applications,
            'interviewers' => $interviewers,
            'modes' => Interview::MODES,
            'daysOfWeek' => InterviewerAvailability::DAYS_OF_WEEK,
            'metrics' => $metrics,
        ]);
    }

    public function store(ScheduleInterviewRequest $request, InterviewSchedulingService $service): RedirectResponse
    {
        $validated = $request->validated();
        $application = Application::with('jobPosting')->findOrFail($validated['application_id']);

        $conflicts = $service->validateNoConflicts(
            $application,
            $validated['interview_date'],
            $validated['start_time'],
            $validated['end_time'],
            $validated['panel_members']
        );

        if (! empty($conflicts)) {
            return back()->withInput()->withErrors($conflicts);
        }

        $interview = $service->schedule($application, $validated, $request->user());

        return redirect()
            ->route('interviews.show', $interview)
            ->with('success', "Interview scheduled for {$application->displayCandidateName()} on {$validated['interview_date']} ({$interview->formattedSlot()}).");
    }

    public function show(Interview $interview): View
    {
        $interview->load(['application.jobPosting', 'panelMembers.availabilities', 'scheduler']);

        $interviewers = User::with('availabilities')
            ->whereIn('role', ['interviewer', 'recruiter', 'hr_manager', 'hiring_manager', 'admin'])
            ->orderBy('name')
            ->get();

        return view('interviews.show', [
            'interview' => $interview,
            'interviewers' => $interviewers,
            'modes' => Interview::MODES,
        ]);
    }

    public function reschedule(
        RescheduleInterviewRequest $request,
        Interview $interview,
        InterviewSchedulingService $service
    ): RedirectResponse {
        if ($interview->status === 'Cancelled' || $interview->status === 'Completed') {
            return back()->withErrors([
                'status' => "Cannot reschedule an interview that is already {$interview->status}.",
            ]);
        }

        $validated = $request->validated();
        $interview->load('application');

        $conflicts = $service->validateNoConflicts(
            $interview->application,
            $validated['interview_date'],
            $validated['start_time'],
            $validated['end_time'],
            $validated['panel_members'],
            $interview->id
        );

        if (! empty($conflicts)) {
            return back()->withInput()->withErrors($conflicts);
        }

        $service->reschedule($interview, $validated, $request->user());

        return redirect()
            ->route('interviews.show', $interview)
            ->with('success', "Interview rescheduled to {$validated['interview_date']} ({$validated['start_time']} - {$validated['end_time']}).");
    }

    public function cancel(
        Request $request,
        Interview $interview,
        InterviewSchedulingService $service
    ): RedirectResponse {
        $data = $request->validate([
            'cancel_reason' => ['required', 'string', 'max:255'],
        ]);

        if ($interview->status === 'Cancelled') {
            return back()->withErrors(['status' => 'This interview is already cancelled.']);
        }

        $service->cancel($interview, $data['cancel_reason'], $request->user());

        return redirect()
            ->route('interviews.show', $interview)
            ->with('success', 'Interview has been cancelled and time slots released.');
    }

    public function storeAvailability(Request $request, InterviewSchedulingService $service): RedirectResponse
    {
        $data = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'day_of_week' => ['required', Rule::in(InterviewerAvailability::DAYS_OF_WEEK)],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i', 'after:start_time'],
        ]);

        InterviewerAvailability::create([
            'user_id' => $data['user_id'],
            'day_of_week' => $data['day_of_week'],
            'start_time' => $service->normalizeTime($data['start_time']),
            'end_time' => $service->normalizeTime($data['end_time']),
            'is_active' => true,
        ]);

        return back()->with('success', "Availability slot added for {$data['day_of_week']}.");
    }

    public function destroyAvailability(InterviewerAvailability $availability): RedirectResponse
    {
        $availability->delete();

        return back()->with('success', 'Availability slot removed.');
    }
}
