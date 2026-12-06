<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    // Filterable Audit Trail for Admin & HR Manager
    public function index(Request $request)
    {
        $query = AuditLog::query();

        if ($request->filled('action')) {
            $query->where('action', $request->action);
        }
        if ($request->filled('actor_role')) {
            $query->where('actor_role', $request->actor_role);
        }
        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('actor_name', 'like', "%{$search}%")
                  ->orWhere('old_value', 'like', "%{$search}%")
                  ->orWhere('new_value', 'like', "%{$search}%");
            });
        }
        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->date_to);
        }

        $logs = $query->latest()->get();
        $actions = AuditLog::select('action')->distinct()->pluck('action');
        $roles = AuditLog::select('actor_role')->distinct()->pluck('actor_role');

        return view('audit.index', compact('logs', 'actions', 'roles'));
    }

    // Export Filtered Audit Trail as CSV
    public function exportCsv(Request $request)
    {
        $query = AuditLog::query();

        if ($request->filled('action')) {
            $query->where('action', $request->action);
        }
        if ($request->filled('actor_role')) {
            $query->where('actor_role', $request->actor_role);
        }
        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->date_to);
        }

        $logs = $query->latest()->get();
        $filename = 'hireiq_audit_trail_' . now()->format('Y_m_d_His') . '.csv';

        $headers = [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ];

        $callback = function () use ($logs) {
            $file = fopen('php://output', 'w');
            fputcsv($file, ['Log ID', 'Timestamp', 'User', 'Role', 'Action', 'Target', 'Old Value', 'New Value']);

            foreach ($logs as $log) {
                fputcsv($file, [
                    $log->id,
                    $log->created_at->format('Y-m-d H:i:s'),
                    $log->actor_name,
                    $log->actor_role,
                    $log->action,
                    "{$log->target_type} #{$log->target_id}",
                    $log->old_value,
                    $log->new_value,
                ]);
            }
            fclose($file);
        };

        return response()->stream($callback, 200, $headers);
    }
}