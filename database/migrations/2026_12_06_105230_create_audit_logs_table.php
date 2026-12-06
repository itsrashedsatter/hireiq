<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('actor_name'); // User performing the action
            $table->string('actor_role'); // Recruiter, Screener, Admin, HR Manager
            $table->string('action'); // e.g., Identity Revealed, Stage Changed, Role Changed
            $table->string('target_type'); // Application, JobPosting, User
            $table->unsignedBigInteger('target_id');
            $table->text('old_value')->nullable();
            $table->text('new_value')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
    }
};