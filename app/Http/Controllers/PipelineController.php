<?php

namespace App\Http\Controllers;

use App\Models\Application;
use App\Models\AuditLog;
use App\Models\JobPosting;
use App\Models\PipelineStageHistory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class PipelineController extends Controller
{
    public function index(Request $request): View
    {
        $jobPostings = JobPosting::withCount('applications')->orderBy('title')->get();

        $selectedJobId = $request->integer('job_posting_id');
        $selectedJob = $selectedJobId
            ? $jobPostings->firstWhere('id', $selectedJobId)
            : $jobPostings->first();

        $stages = Application::PIPELINE_STAGES;
        $board = collect($stages)->mapWithKeys(fn (string $stage) => [$stage => collect()]);

        $recentHistories = collect();

        if ($selectedJob !== null) {
            $applications = Application::with(['jobPosting', 'stageHistories.mover', 'interviews'])
                ->where('job_posting_id', $selectedJob->id)
                ->latest()
                ->get();

            foreach ($applications as $app) {
                // Normalize any legacy 'Shortlisted' status from Feature 7 into 'Screening' bucket if not in standard columns
                $column = in_array($app->status, $stages, true) ? $app->status : 'Screening';
                $board[$column]->push($app);
            }

            $recentHistories = PipelineStageHistory::with(['application', 'mover'])
                ->where('job_posting_id', $selectedJob->id)
                ->orderByDesc('moved_at')
                ->orderByDesc('id')
                ->limit(15)
                ->get();
        }

        return view('pipeline.index', [
            'jobPostings' => $jobPostings,
            'selectedJob' => $selectedJob,
            'stages' => $stages,
            'board' => $board,
            'allowedTransitions' => Application::ALLOWED_TRANSITIONS,
            'recentHistories' => $recentHistories,
        ]);
    }

    public function move(Request $request, Application $application): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'to_stage' => ['required', Rule::in(Application::PIPELINE_STAGES)],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $fromStage = $application->status;
        $toStage = $validated['to_stage'];

        if ($fromStage === $toStage) {
            $msg = "Application #{$application->id} is already in {$toStage}.";

            return $request->expectsJson()
                ? response()->json(['success' => true, 'message' => $msg])
                : back()->with('success', $msg);
        }

        if (! $application->canTransitionTo($toStage)) {
            $allowedList = empty($application->allowedNextStages())
                ? 'None (terminal stage)'
                : implode(', ', $application->allowedNextStages());
            $errorMsg = "Transition from '{$fromStage}' to '{$toStage}' is not permitted. Allowed next stages: {$allowedList}.";

            if ($request->expectsJson()) {
                return response()->json([
                    'success' => false,
                    'message' => $errorMsg,
                    'allowed_next_stages' => $application->allowedNextStages(),
                ], 422);
            }

            return back()->withErrors(['pipeline' => $errorMsg]);
        }

        $actor = $request->user();

        $history = DB::transaction(function () use ($application, $fromStage, $toStage, $validated, $actor) {
            $application->update(['status' => $toStage]);

            $history = PipelineStageHistory::create([
                'application_id' => $application->id,
                'job_posting_id' => $application->job_posting_id,
                'moved_by' => $actor->id,
                'from_stage' => $fromStage,
                'to_stage' => $toStage,
                'notes' => $validated['notes'] ?? null,
                'moved_at' => now(),
            ]);

            AuditLog::create([
                'user_id' => $actor->id,
                'actor_name' => $actor->name,
                'actor_role' => $actor->role,
                'action' => 'Pipeline Stage Changed',
                'target_type' => 'Application',
                'target_id' => $application->id,
                'old_value' => $fromStage,
                'new_value' => $toStage,
            ]);

            return $history->load('mover');
        });

        $successMsg = "Moved {$application->displayCandidateName()} from {$fromStage} to {$toStage}.";

        if ($request->expectsJson()) {
            return response()->json([
                'success' => true,
                'message' => $successMsg,
                'application' => [
                    'id' => $application->id,
                    'status' => $application->status,
                    'allowed_next_stages' => $application->allowedNextStages(),
                ],
                'history' => [
                    'id' => $history->id,
                    'from_stage' => $history->from_stage,
                    'to_stage' => $history->to_stage,
                    'moved_by_name' => $history->mover?->name ?? 'System',
                    'moved_at_human' => $history->moved_at->format('d M Y H:i'),
                ],
            ]);
        }

        return back()->with('success', $successMsg);
    }
}
