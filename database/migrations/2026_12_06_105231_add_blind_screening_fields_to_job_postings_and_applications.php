<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('job_postings', function (Blueprint $table) {
            $table->boolean('blind_screening')->default(true)->after('status');
        });

        Schema::table('applications', function (Blueprint $table) {
            $table->string('gender')->nullable()->after('phone');
            $table->integer('age')->nullable()->after('gender');
            $table->string('photo_path')->nullable()->after('age');
            $table->boolean('identity_revealed')->default(false)->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('job_postings', function (Blueprint $table) {
            $table->dropColumn('blind_screening');
        });

        Schema::table('applications', function (Blueprint $table) {
            $table->dropColumn(['gender', 'age', 'photo_path', 'identity_revealed']);
        });
    }
};