<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\InterviewController;
use App\Http\Controllers\PipelineController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => redirect()->route('pipeline.index'));

Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
Route::post('/login', [AuthController::class, 'login'])->name('login.submit');
Route::post('/logout', [AuthController::class, 'logout'])->name('logout')->middleware('auth');

Route::middleware(['auth', 'role:recruiter,hr_manager,hiring_manager,admin'])->group(function () {
    // Feature 8: Applicant Pipeline (Kanban) Management
    Route::get('/pipeline', [PipelineController::class, 'index'])->name('pipeline.index');
    Route::patch('/pipeline/applications/{application}/move', [PipelineController::class, 'move'])->name('pipeline.move');

    // Feature 9: Interview Scheduling & Conflict Detection
    Route::get('/interviews', [InterviewController::class, 'index'])->name('interviews.index');
    Route::post('/interviews', [InterviewController::class, 'store'])->name('interviews.store');
    Route::get('/interviews/{interview}', [InterviewController::class, 'show'])->name('interviews.show');
    Route::patch('/interviews/{interview}/reschedule', [InterviewController::class, 'reschedule'])->name('interviews.reschedule');
    Route::patch('/interviews/{interview}/cancel', [InterviewController::class, 'cancel'])->name('interviews.cancel');

    Route::post('/interviewer-availabilities', [InterviewController::class, 'storeAvailability'])->name('availabilities.store');
    Route::delete('/interviewer-availabilities/{availability}', [InterviewController::class, 'destroyAvailability'])->name('availabilities.destroy');
});
