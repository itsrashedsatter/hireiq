<?php

namespace Tests\Feature;

use App\Models\Application;
use App\Models\Interview;
use App\Models\InterviewerAvailability;
use App\Models\JobPosting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class Sprint2PipelineAndInterviewTest extends TestCase
{
    use RefreshDatabase;

    private User $recruiter;
    private User $interviewer1;
    private User $interviewer2;
    private JobPosting $job;

    protected function setUp(): void
    {
        parent::setUp();

        $this->recruiter = User::factory()->create(['role' => 'recruiter', 'name' => 'Mehrab Arefin']);
        $this->interviewer1 = User::factory()->create(['role' => 'interviewer', 'name' => 'Interviewer One']);
        $this->interviewer2 = User::factory()->create(['role' => 'interviewer', 'name' => 'Interviewer Two']);

        $this->job = JobPosting::create([
            'title' => 'Backend Engineer',
            'department' => 'Engineering',
            'location' => 'Dhaka',
            'type' => 'Full-Time',
            'salary_range' => '80,000 BDT',
            'description' => 'Laravel & MySQL role.',
            'status' => 'Published',
            'blind_screening' => false,
            'deadline' => now()->addDays(20)->toDateString(),
        ]);
    }

    private function makeApplication(string $name = 'Candidate A', string $email = 'cand@example.com', string $status = 'Applied'): Application
    {
        return Application::create([
            'job_posting_id' => $this->job->id,
            'candidate_name' => $name,
            'email' => $email,
            'phone' => '01700000001',
            'resume_path' => 'resumes/test.pdf',
            'status' => $status,
            'identity_revealed' => true,
        ]);
    }

    private function nextMondayDate(): Carbon
    {
        $date = Carbon::today()->addDay();
        while (! $date->isMonday()) {
            $date->addDay();
        }

        return $date;
    }

    public function test_guests_cannot_access_pipeline_or_interviews(): void
    {
        $this->get(route('pipeline.index'))->assertRedirect(route('login'));
        $this->get(route('interviews.index'))->assertRedirect(route('login'));
    }

    public function test_f8_kanban_board_allows_valid_stage_transitions_and_logs_user_and_time(): void
    {
        $app = $this->makeApplication('Sadia Sultana', 'sadia@example.com', 'Applied');

        $this->actingAs($this->recruiter)
            ->patchJson(route('pipeline.move', $app), [
                'to_stage' => 'Screening',
                'notes' => 'Good resume match.',
            ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('application.status', 'Screening');

        $this->assertDatabaseHas('applications', [
            'id' => $app->id,
            'status' => 'Screening',
        ]);

        $this->assertDatabaseHas('pipeline_stage_histories', [
            'application_id' => $app->id,
            'moved_by' => $this->recruiter->id,
            'from_stage' => 'Applied',
            'to_stage' => 'Screening',
            'notes' => 'Good resume match.',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'target_type' => 'Application',
            'target_id' => $app->id,
            'action' => 'Pipeline Stage Changed',
            'old_value' => 'Applied',
            'new_value' => 'Screening',
        ]);
    }

    public function test_f8_kanban_board_blocks_disallowed_stage_jumps(): void
    {
        $app = $this->makeApplication('Tanvir', 'tanvir@example.com', 'Applied');

        // Cannot jump straight from Applied -> Hired or Applied -> Offer
        $this->actingAs($this->recruiter)
            ->patchJson(route('pipeline.move', $app), ['to_stage' => 'Hired'])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertSame('Applied', $app->fresh()->status);
        $this->assertDatabaseCount('pipeline_stage_histories', 0);
    }

    public function test_f8_kanban_masks_identity_when_blind_screening_is_enabled(): void
    {
        $blindJob = JobPosting::create([
            'title' => 'Blind Role',
            'department' => 'AI',
            'location' => 'Remote',
            'type' => 'Full-Time',
            'salary_range' => '90,000 BDT',
            'description' => 'Blind screening enabled.',
            'status' => 'Published',
            'blind_screening' => true,
            'deadline' => now()->addDays(15)->toDateString(),
        ]);

        $blindApp = Application::create([
            'job_posting_id' => $blindJob->id,
            'candidate_name' => 'Secret Candidate Name',
            'email' => 'secret@example.com',
            'phone' => '01999999999',
            'resume_path' => 'resumes/secret.pdf',
            'status' => 'Applied',
            'identity_revealed' => false,
        ]);

        $this->actingAs($this->recruiter)
            ->get(route('pipeline.index', ['job_posting_id' => $blindJob->id]))
            ->assertOk()
            ->assertSee('Candidate #' . $blindApp->id)
            ->assertDontSee('Secret Candidate Name');
    }

    public function test_f9_schedules_interview_when_panel_available_and_prevents_unavailable_slots(): void
    {
        $monday = $this->nextMondayDate();
        $app = $this->makeApplication('Rafiq', 'rafiq@example.com', 'Interview');

        InterviewerAvailability::create([
            'user_id' => $this->interviewer1->id,
            'day_of_week' => 'Monday',
            'start_time' => '09:00:00',
            'end_time' => '13:00:00',
            'is_active' => true,
        ]);

        // Attempt outside available window (15:00 - 16:00) -> must fail
        $this->actingAs($this->recruiter)
            ->post(route('interviews.store'), [
                'application_id' => $app->id,
                'round_name' => 'Tech Round',
                'interview_date' => $monday->toDateString(),
                'start_time' => '15:00',
                'end_time' => '16:00',
                'mode' => 'Online',
                'location_or_link' => 'https://meet.google.com/abc',
                'panel_members' => [$this->interviewer1->id],
            ])
            ->assertSessionHasErrors('panel_members');

        $this->assertDatabaseCount('interviews', 0);

        // Attempt inside available window (10:00 - 11:00) -> must succeed
        $this->actingAs($this->recruiter)
            ->post(route('interviews.store'), [
                'application_id' => $app->id,
                'round_name' => 'Tech Round',
                'interview_date' => $monday->toDateString(),
                'start_time' => '10:00',
                'end_time' => '11:00',
                'mode' => 'Online',
                'location_or_link' => 'https://meet.google.com/abc',
                'panel_members' => [$this->interviewer1->id],
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('interviews', [
            'application_id' => $app->id,
            'status' => 'Scheduled',
            'mode' => 'Online',
        ]);
    }

    public function test_f9_prevents_interviewer_and_candidate_double_booking(): void
    {
        $monday = $this->nextMondayDate();
        $app1 = $this->makeApplication('Candidate One', 'c1@example.com', 'Interview');
        $app2 = $this->makeApplication('Candidate Two', 'c2@example.com', 'Interview');

        foreach ([$this->interviewer1, $this->interviewer2] as $iv) {
            InterviewerAvailability::create([
                'user_id' => $iv->id,
                'day_of_week' => 'Monday',
                'start_time' => '09:00:00',
                'end_time' => '17:00:00',
                'is_active' => true,
            ]);
        }

        // Book interviewer1 with app1 from 10:00 to 11:00
        $this->actingAs($this->recruiter)->post(route('interviews.store'), [
            'application_id' => $app1->id,
            'round_name' => 'Round 1',
            'interview_date' => $monday->toDateString(),
            'start_time' => '10:00',
            'end_time' => '11:00',
            'mode' => 'Online',
            'location_or_link' => 'https://meet.google.com/room1',
            'panel_members' => [$this->interviewer1->id],
        ])->assertRedirect();

        // 1. Overlapping booking for interviewer1 (10:30 - 11:30) with app2 must be blocked
        $this->actingAs($this->recruiter)->post(route('interviews.store'), [
            'application_id' => $app2->id,
            'round_name' => 'Round 1',
            'interview_date' => $monday->toDateString(),
            'start_time' => '10:30',
            'end_time' => '11:30',
            'mode' => 'Online',
            'location_or_link' => 'https://meet.google.com/room2',
            'panel_members' => [$this->interviewer1->id],
        ])->assertSessionHasErrors('panel_members');

        // 2. Overlapping booking for candidate app1 (10:15 - 10:45) even with a DIFFERENT interviewer must be blocked
        $this->actingAs($this->recruiter)->post(route('interviews.store'), [
            'application_id' => $app1->id,
            'round_name' => 'HR Round',
            'interview_date' => $monday->toDateString(),
            'start_time' => '10:15',
            'end_time' => '10:45',
            'mode' => 'Phone',
            'location_or_link' => '+8801700000000',
            'panel_members' => [$this->interviewer2->id],
        ])->assertSessionHasErrors('interview_date');

        $this->assertDatabaseCount('interviews', 1);
    }

    public function test_f9_reschedule_and_cancel_release_slots_and_calendars_render(): void
    {
        $monday = $this->nextMondayDate();
        $app1 = $this->makeApplication('Candidate One', 'c1@example.com', 'Interview');
        $app2 = $this->makeApplication('Candidate Two', 'c2@example.com', 'Interview');

        InterviewerAvailability::create([
            'user_id' => $this->interviewer1->id,
            'day_of_week' => 'Monday',
            'start_time' => '09:00:00',
            'end_time' => '17:00:00',
            'is_active' => true,
        ]);

        $this->actingAs($this->recruiter)->post(route('interviews.store'), [
            'application_id' => $app1->id,
            'round_name' => 'Tech Round',
            'interview_date' => $monday->toDateString(),
            'start_time' => '10:00',
            'end_time' => '11:00',
            'mode' => 'Online',
            'location_or_link' => 'https://meet.google.com/r1',
            'panel_members' => [$this->interviewer1->id],
        ]);

        $interview = Interview::firstOrFail();

        // Reschedule to 14:00 - 15:00
        $this->actingAs($this->recruiter)
            ->patch(route('interviews.reschedule', $interview), [
                'round_name' => 'Tech Round (Rescheduled)',
                'interview_date' => $monday->toDateString(),
                'start_time' => '14:00',
                'end_time' => '15:00',
                'mode' => 'In-Person',
                'location_or_link' => 'Room 402',
                'panel_members' => [$this->interviewer1->id],
            ])
            ->assertRedirect(route('interviews.show', $interview));

        $this->assertSame('Rescheduled', $interview->fresh()->status);
        $this->assertSame('14:00 - 15:00', $interview->fresh()->formattedSlot());

        // Cancel interview
        $this->actingAs($this->recruiter)
            ->patch(route('interviews.cancel', $interview), [
                'cancel_reason' => 'Candidate requested postponement',
            ])
            ->assertRedirect(route('interviews.show', $interview));

        $this->assertSame('Cancelled', $interview->fresh()->status);

        // Now app2 CAN book the freed 14:00 - 15:00 slot with interviewer1
        $this->actingAs($this->recruiter)->post(route('interviews.store'), [
            'application_id' => $app2->id,
            'round_name' => 'Tech Round',
            'interview_date' => $monday->toDateString(),
            'start_time' => '14:00',
            'end_time' => '15:00',
            'mode' => 'Online',
            'location_or_link' => 'https://meet.google.com/r2',
            'panel_members' => [$this->interviewer1->id],
        ])->assertRedirect();

        $this->assertDatabaseCount('interviews', 2);

        // Monthly, Weekly, and List calendar views render cleanly
        $this->actingAs($this->recruiter)->get(route('interviews.index', ['view' => 'month', 'date' => $monday->toDateString()]))->assertOk();
        $this->actingAs($this->recruiter)->get(route('interviews.index', ['view' => 'week', 'date' => $monday->toDateString()]))->assertOk();
        $this->actingAs($this->recruiter)->get(route('interviews.index', ['view' => 'list']))->assertOk();
    }
}
