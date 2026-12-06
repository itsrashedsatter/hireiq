<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\CandidatePortalController;
use App\Http\Controllers\BlindScreeningController;
use App\Http\Controllers\AuditLogController;

// Feature 3: Candidate Application Portal
Route::get('/', [CandidatePortalController::class, 'index'])->name('portal.index');
Route::get('/jobs/{id}', [CandidatePortalController::class, 'show'])->name('portal.show');
Route::post('/jobs/{id}/apply', [CandidatePortalController::class, 'apply'])->name('portal.apply');
Route::get('/track-status', [CandidatePortalController::class, 'track'])->name('portal.track');

// Feature 7: Blind Screening Mode (Recruiter, Screener)
Route::get('/blind-screening', [BlindScreeningController::class, 'index'])->name('blind.index');
Route::post('/blind-screening/job/{jobId}/toggle', [BlindScreeningController::class, 'toggleJobBlindMode'])->name('blind.toggle');
Route::post('/blind-screening/application/{id}/reveal', [BlindScreeningController::class, 'revealIdentity'])->name('blind.reveal');
Route::post('/blind-screening/application/{id}/shortlist', [BlindScreeningController::class, 'shortlist'])->name('blind.shortlist');

// Feature 20: Hiring Audit Trail & Activity Log (Admin, HR Manager)
Route::get('/audit-logs', [AuditLogController::class, 'index'])->name('audit.index');
Route::get('/audit-logs/export', [AuditLogController::class, 'exportCsv'])->name('audit.export');