<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('interviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('application_id')->constrained('applications')->cascadeOnDelete();
            $table->foreignId('job_posting_id')->constrained('job_postings')->cascadeOnDelete();
            $table->foreignId('scheduled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('round_name', 120)->default('Technical Interview');
            $table->date('interview_date')->index();
            $table->time('start_time');
            $table->time('end_time');
            $table->string('mode', 40)->default('Online'); // Online, In-Person, Phone
            $table->string('location_or_link', 255);
            $table->string('status', 30)->default('Scheduled')->index(); // Scheduled, Rescheduled, Completed, Cancelled
            $table->text('notes')->nullable();
            $table->string('cancel_reason', 255)->nullable();
            $table->timestamps();

            $table->index(['interview_date', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('interviews');
    }
};
