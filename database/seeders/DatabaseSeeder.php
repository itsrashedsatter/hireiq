<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\JobPosting;
use App\Models\Application;
use App\Models\AuditLog;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $job1 = JobPosting::create([
            'title' => 'Junior Backend Engineer (Java/PHP)',
            'department' => 'Engineering',
            'location' => 'Dhaka',
            'type' => 'Full-Time',
            'salary_range' => '45,000 - 65,000 BDT',
            'description' => 'Build scalable backend APIs, manage MySQL databases, and optimize core services.',
            'status' => 'Published',
            'blind_screening' => true,
            'deadline' => '2026-12-25',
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
            'deadline' => '2026-12-28',
        ]);

        $app1 = Application::create([
            'job_posting_id' => $job1->id,
            'candidate_name' => 'Tanvir Ahmed',
            'email' => 'tanvir.ahmed@example.com',
            'phone' => '01711000111',
            'gender' => 'Male',
            'age' => 24,
            'resume_path' => 'resumes/sample_tanvir.pdf',
            'cover_letter' => 'Experienced in Laravel, REST APIs, and MySQL optimization.',
            'status' => 'Applied',
            'identity_revealed' => false,
        ]);

        $app2 = Application::create([
            'job_posting_id' => $job1->id,
            'candidate_name' => 'Nusrat Jahan',
            'email' => 'nusrat.jahan@example.com',
            'phone' => '01811000222',
            'gender' => 'Female',
            'age' => 23,
            'resume_path' => 'resumes/sample_nusrat.pdf',
            'cover_letter' => 'Strong background in Java Spring Boot, DSA, and backend systems.',
            'status' => 'Screening',
            'identity_revealed' => false,
        ]);

        $app3 = Application::create([
            'job_posting_id' => $job2->id,
            'candidate_name' => 'Rafiqul Islam',
            'email' => 'rafiq.nlp@example.com',
            'phone' => '01911000333',
            'gender' => 'Male',
            'age' => 26,
            'resume_path' => 'resumes/sample_rafiq.pdf',
            'cover_letter' => 'Built spaCy NER extractors and TF-IDF ranking pipelines in Python.',
            'status' => 'Shortlisted',
            'identity_revealed' => true,
        ]);

        AuditLog::create([
            'actor_name' => 'Farjana Jahan (HR Manager)',
            'actor_role' => 'HR Manager',
            'action' => 'Offer Approval',
            'target_type' => 'Application',
            'target_id' => $app3->id,
            'old_value' => 'Status: Interview',
            'new_value' => 'Status: Shortlisted (Auto-Revealed)',
        ]);

        AuditLog::create([
            'actor_name' => 'System Admin',
            'actor_role' => 'Admin',
            'action' => 'Role Change',
            'target_type' => 'User',
            'target_id' => 2,
            'old_value' => 'Role: Recruiter',
            'new_value' => 'Role: Screener',
        ]);
    }
}