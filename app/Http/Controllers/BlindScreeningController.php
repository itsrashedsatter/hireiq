<?php

namespace App\Http\Controllers;

use App\Models\JobPosting;
use App\Models\Application;
use App\Models\AuditLog;
use Illuminate\Http\Request;

class BlindScreeningController extends Controller
{
    // Display Blind Screening View for Screeners & Recruiters
    public function index(Request $request)
    {
        $jobs = JobPosting::all();
        $selectedJobId = $request->input('job_id', $jobs->first()?->id);
        $selectedJob = JobPosting::find($selectedJobId);

        $applications = Application::with('jobPosting')
            ->when($selectedJobId, fn($q) => $q->where('job_posting_id', $selectedJobId))
            ->latest()
            ->get();

        return view('applications.blind_view', compact('jobs', 'selectedJob', 'applications'));
    }

    // Toggle Blind Screening Mode on a Job Posting (Per-Job Option)
    public function toggleJobBlindMode(Request $request, $jobId)
    {
        $job = JobPosting::findOrFail($jobId);
        $oldState = $job->blind_screening ? 'Blind Mode ON' : 'Blind Mode OFF';
        $job->blind_screening = !$job->blind_screening;
        $job->save();
        $newState = $job->blind_screening ? 'Blind Mode ON' : 'Blind Mode OFF';

        AuditLog::create([
            'actor_name' => $request->input('actor_name', 'Recruiter Lead'),
            'actor_role' => 'Recruiter',
            'action' => 'Blind Mode Setting Changed',
            'target_type' => 'JobPosting',
            'target_id' => $job->id,
            'old_value' => $oldState,
            'new_value' => $newState,
        ]);

        return back()->with('success', "Updated {$job->title}: {$newState}.");
    }

    // Manually Reveal Candidate Identity & Record in Audit Log
    public function revealIdentity(Request $request, $id)
    {
        $application = Application::findOrFail($id);

        if (!$application->identity_revealed) {
            $application->identity_revealed = true;
            $application->save();

            AuditLog::create([
                'actor_name' => $request->input('actor_name', 'Screener User'),
                'actor_role' => $request->input('actor_role', 'Screener'),
                'action' => 'Identity Revealed',
                'target_type' => 'Application',
                'target_id' => $application->id,
                'old_value' => 'Masked (Candidate #' . $application->id . ')',
                'new_value' => 'Revealed (' . $application->candidate_name . ' / ' . $application->email . ')',
            ]);
        }

        return back()->with('success', "Identity revealed for Application #{$application->id} and logged in the Audit Trail.");
    }

    // Shortlist Candidate (Automatically Unlocks Identity & Logs Stage Change)
    public function shortlist(Request $request, $id)
    {
        $application = Application::findOrFail($id);
        $oldStatus = $application->status;

        $application->status = 'Shortlisted';
        $application->identity_revealed = true;
        $application->save();

        AuditLog::create([
            'actor_name' => $request->input('actor_name', 'Screener User'),
            'actor_role' => $request->input('actor_role', 'Screener'),
            'action' => 'Stage Change & Shortlist',
            'target_type' => 'Application',
            'target_id' => $application->id,
            'old_value' => "Status: {$oldStatus} | Identity: Hidden",
            'new_value' => "Status: Shortlisted | Identity: Revealed ({$application->candidate_name})",
        ]);

        return back()->with('success', "Candidate #{$application->id} shortlisted. Identity is now visible.");
    }
}