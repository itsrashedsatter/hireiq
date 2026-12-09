<?php

namespace Database\Seeders;

use App\Models\Application;
use App\Models\Interview;
use App\Models\InterviewerAvailability;
use App\Models\JobPosting;
use App\Models\PipelineStageHistory;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;

class HireIqSprint2Seeder extends Seeder
{
    public function run(): void
    {
        $recruiter = User::firstOrCreate(
            ['email' => 'recruiter@hireiq.test'],
            ['name' => 'Mehrab Arefin (Recruiter)', 'password' => Hash::make('Password123!'), 'role' => 'recruiter']
        );
        $recruiter->forceFill(['role' => 'recruiter'])->save();

        $hr = User::firstOrCreate(
            ['email' => 'hr@hireiq.test'],
            ['name' => 'Farjana Jahan (HR Manager)', 'password' => Hash::make('Password123!'), 'role' => 'hr_manager']
        );
        $hr->forceFill(['role' => 'hr_manager'])->save();

        $interviewer1 = User::firstOrCreate(
            ['email' => 'interviewer1@hireiq.test'],
            ['name' => 'Tanvir Ahmed (Tech Lead)', 'password' => Hash::make('Password123!'), 'role' => 'interviewer']
        );
        $interviewer1->forceFill(['role' => 'interviewer'])->save();

        $interviewer2 = User::firstOrCreate(
            ['email' => 'interviewer2@hireiq.test'],
            ['name' => 'Nusrat Jahan (Senior Architect)', 'password' => Hash::make('Password123!'), 'role' => 'interviewer']
        );
        $interviewer2->forceFill(['role' => 'interviewer'])->save();

        // Seed weekly availability windows (Mon-Fri 09:00-17:00) if empty
        if (InterviewerAvailability::count() === 0) {
            foreach (['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as $day) {
                InterviewerAvailability::create([
                    'user_id' => $interviewer1->id,
                    'day_of_week' => $day,
                    'start_time' => '09:00:00',
                    'end_time' => '17:00:00',
                    'is_active' => true,
                ]);
                InterviewerAvailability::create([
                    'user_id' => $interviewer2->id,
                    'day_of_week' => $day,
                    'start_time' => '10:00:00',
                    'end_time' => '18:00:00',
                    'is_active' => true,
                ]);
                InterviewerAvailability::create([
                    'user_id' => $hr->id,
                    'day_of_week' => $day,
                    'start_time' => '09:00:00',
                    'end_time' => '16:00:00',
                    'is_active' => true,
                ]);
            }
        }

        if (JobPosting::count() === 0) {
            $job1 = JobPosting::create([
                'title' => 'Senior Laravel Backend Engineer',
                'department' => 'Engineering',
                'location' => 'Dhaka / Hybrid',
                'type' => 'Full-Time',
                'salary_range' => '80,000 - 115,000 BDT',
                'description' => 'Build scalable Laravel MVC applications, Eloquent queries, and MySQL 8.0 schemas.',
                'status' => 'Published',
                'blind_screening' => false,
                'deadline' => now()->addDays(20)->toDateString(),
            ]);

            $job2 = JobPosting::create([
                'title' => 'AI / NLP Engineer',
                'department' => 'AI & Data',
                'location' => 'Remote',
                'type' => 'Full-Time',
                'salary_range' => '70,000 - 100,000 BDT',
                'description' => 'Develop resume parsing pipelines using spaCy and TF-IDF matching models.',
                'status' => 'Published',
                'blind_screening' => true,
                'deadline' => now()->addDays(25)->toDateString(),
            ]);

            $app1 = Application::create([
                'job_posting_id' => $job1->id,
                'candidate_name' => 'Sadia Sultana',
                'email' => 'sadia.sultana@example.com',
                'phone' => '01711000101',
                'resume_path' => 'resumes/sadia_sultana.pdf',
                'cover_letter' => '5 years experience in PHP, Laravel, and MySQL.',
                'status' => 'Applied',
                'identity_revealed' => true,
            ]);

            $app2 = Application::create([
                'job_posting_id' => $job1->id,
                'candidate_name' => 'Rafiqul Islam',
                'email' => 'rafiqul.islam@example.com',
                'phone' => '01811000202',
                'resume_path' => 'resumes/rafiqul_islam.pdf',
                'cover_letter' => 'Strong background in REST APIs and automated PHPUnit testing.',
                'status' => 'Screening',
                'identity_revealed' => true,
            ]);

            $app3 = Application::create([
                'job_posting_id' => $job1->id,
                'candidate_name' => 'Tahmid Hassan',
                'email' => 'tahmid.hassan@example.com',
                'phone' => '01911000303',
                'resume_path' => 'resumes/tahmid_hassan.pdf',
                'cover_letter' => 'Architected high-throughput queues and microservices.',
                'status' => 'Interview',
                'identity_revealed' => true,
            ]);

            $app4 = Application::create([
                'job_posting_id' => $job1->id,
                'candidate_name' => 'Farhana Akter',
                'email' => 'farhana.akter@example.com',
                'phone' => '01611000404',
                'resume_path' => 'resumes/farhana_akter.pdf',
                'cover_letter' => 'Senior full-stack developer with strong database tuning experience.',
                'status' => 'Offer',
                'identity_revealed' => true,
            ]);

            Application::create([
                'job_posting_id' => $job2->id,
                'candidate_name' => 'Mahmudul Hasan',
                'email' => 'mahmudul.nlp@example.com',
                'phone' => '01511000505',
                'resume_path' => 'resumes/mahmudul.pdf',
                'cover_letter' => 'NLP specialist with spaCy and scikit-learn experience.',
                'status' => 'Applied',
                'identity_revealed' => false,
            ]);

            PipelineStageHistory::create([
                'application_id' => $app2->id,
                'job_posting_id' => $job1->id,
                'moved_by' => $recruiter->id,
                'from_stage' => 'Applied',
                'to_stage' => 'Screening',
                'notes' => 'Passed initial skill screening.',
                'moved_at' => now()->subDays(2),
            ]);

            PipelineStageHistory::create([
                'application_id' => $app3->id,
                'job_posting_id' => $job1->id,
                'moved_by' => $recruiter->id,
                'from_stage' => 'Screening',
                'to_stage' => 'Interview',
                'notes' => 'Shortlisted for Technical Round 1.',
                'moved_at' => now()->subDay(),
            ]);

            PipelineStageHistory::create([
                'application_id' => $app4->id,
                'job_posting_id' => $job1->id,
                'moved_by' => $hr->id,
                'from_stage' => 'Interview',
                'to_stage' => 'Offer',
                'notes' => 'Panel approved for formal offer.',
                'moved_at' => now()->subHours(6),
            ]);

            // Pick a weekday (Monday-Friday) for seeded interviews
            $nextWeekday = Carbon::today()->addDay();
            while ($nextWeekday->isWeekend()) {
                $nextWeekday->addDay();
            }

            $iv1 = Interview::create([
                'application_id' => $app3->id,
                'job_posting_id' => $job1->id,
                'scheduled_by' => $recruiter->id,
                'round_name' => 'Technical Round 1',
                'interview_date' => $nextWeekday->toDateString(),
                'start_time' => '11:00:00',
                'end_time' => '12:00:00',
                'mode' => 'Online',
                'location_or_link' => 'https://meet.google.com/hireiq-tech-r1',
                'status' => 'Scheduled',
                'notes' => 'Focus on Laravel MVC, Eloquent relationships, and MySQL indexing.',
            ]);
            $iv1->panelMembers()->sync([
                $interviewer1->id => ['role_in_panel' => 'Lead Interviewer'],
                $interviewer2->id => ['role_in_panel' => 'Panelist'],
            ]);
        }
    }
}
