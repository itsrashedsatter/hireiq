<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('job_postings', function (Blueprint $table) {
            if (! Schema::hasColumn('job_postings', 'blind_screening')) {
                $table->boolean('blind_screening')->default(true)->after('status');
            }
        });

        Schema::table('applications', function (Blueprint $table) {
            if (! Schema::hasColumn('applications', 'gender')) {
                $table->string('gender')->nullable()->after('phone');
            }
            if (! Schema::hasColumn('applications', 'age')) {
                $table->integer('age')->nullable()->after('gender');
            }
            if (! Schema::hasColumn('applications', 'photo_path')) {
                $table->string('photo_path')->nullable()->after('age');
            }
            if (! Schema::hasColumn('applications', 'identity_revealed')) {
                $table->boolean('identity_revealed')->default(false)->after('status');
            }
        });
    }

    public function down(): void
    {
        Schema::table('job_postings', function (Blueprint $table) {
            if (Schema::hasColumn('job_postings', 'blind_screening')) {
                $table->dropColumn('blind_screening');
            }
        });

        Schema::table('applications', function (Blueprint $table) {
            foreach (['gender', 'age', 'photo_path', 'identity_revealed'] as $col) {
                if (Schema::hasColumn('applications', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
