<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('applications')) {
            Schema::create('applications', function (Blueprint $table) {
                $table->id();
                $table->foreignId('job_posting_id')->constrained('job_postings')->onDelete('cascade');
                $table->string('candidate_name');
                $table->string('email');
                $table->string('phone');
                $table->string('resume_path');
                $table->text('cover_letter')->nullable();
                $table->string('status')->default('Applied');
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('applications');
    }
};
