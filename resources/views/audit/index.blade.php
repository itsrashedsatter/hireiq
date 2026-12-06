<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>HireIQ - Hiring Audit Trail & Activity Log (F20)</title>
    <style>
        * { box-sizing: border-box; font-family: 'Segoe UI', Tahoma, sans-serif; }
        body { margin: 0; background: #f3f4f6; color: #1f2937; }
        nav { background: #1e3a8a; color: #fff; padding: 1rem 2rem; display: flex; justify-content: space-between; align-items: center; }
        nav a { color: #fff; text-decoration: none; margin-left: 1.5rem; font-weight: 600; }
        .container { max-width: 1150px; margin: 2rem auto; padding: 0 1rem; }
        .card { background: #fff; border-radius: 8px; padding: 1.5rem; margin-bottom: 1.25rem; box-shadow: 0 2px 6px rgba(0,0,0,0.06); }
        .btn { background: #2563eb; color: #fff; padding: 0.55rem 1.1rem; border-radius: 6px; text-decoration: none; border: none; cursor: pointer; font-weight: 600; display: inline-block; }
        .btn-export { background: #059669; }
        .btn-reset { background: #6b7280; }
        .filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 0.75rem; margin-bottom: 1rem; }
        input, select { width: 100%; padding: 0.55rem; border: 1px solid #d1d5db; border-radius: 6px; }
        table { width: 100%; border-collapse: collapse; margin-top: 0.5rem; font-size: 0.92rem; }
        th, td { padding: 0.75rem; text-align: left; border-bottom: 1px solid #e5e7eb; }
        th { background: #f9fafb; font-weight: 700; color: #374151; }
        .badge { padding: 0.2rem 0.6rem; border-radius: 999px; font-size: 0.78rem; font-weight: 600; background: #dbeafe; color: #1e40af; }
        .old-val { color: #991b1b; background: #fee2e2; padding: 0.15rem 0.4rem; border-radius: 4px; font-size: 0.85rem; }
        .new-val { color: #166534; background: #dcfce7; padding: 0.15rem 0.4rem; border-radius: 4px; font-size: 0.85rem; }
    </style>
</head>
<body>
    <nav>
        <div><strong>HireIQ</strong> | Hiring Audit Trail & Activity Log (F20)</div>
        <div>
            <a href="{{ route('portal.index') }}">Job Portal (F3)</a>
            <a href="{{ route('blind.index') }}">Blind Screening (F7)</a>
            <a href="{{ route('audit.index') }}">Audit Trail (F20)</a>
        </div>
    </nav>

    <div class="container">
        <div class="card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
                <h2 style="margin:0;">System Audit Log (Admin & HR Manager)</h2>
                <a href="{{ route('audit.export', request()->query()) }}" class="btn btn-export">
                    Export Filtered Log (CSV)
                </a>
            </div>

            <form method="GET" action="{{ route('audit.index') }}">
                <div class="filters">
                    <input type="text" name="search" placeholder="Search user or value..." value="{{ request('search') }}">
                    <select name="action">
                        <option value="">All Sensitive Actions</option>
                        @foreach($actions as $act)
                            <option value="{{ $act }}" {{ request('action') == $act ? 'selected' : '' }}>{{ $act }}</option>
                        @endforeach
                    </select>
                    <select name="actor_role">
                        <option value="">All Roles</option>
                        @foreach($roles as $role)
                            <option value="{{ $role }}" {{ request('actor_role') == $role ? 'selected' : '' }}>{{ $role }}</option>
                        @endforeach
                    </select>
                    <input type="date" name="date_from" value="{{ request('date_from') }}">
                    <input type="date" name="date_to" value="{{ request('date_to') }}">
                </div>
                <button type="submit" class="btn">Filter Logs</button>
                <a href="{{ route('audit.index') }}" class="btn btn-reset">Reset</a>
            </form>
        </div>

        <div class="card" style="overflow-x:auto;">
            <table>
                <thead>
                    <tr>
                        <th>Timestamp</th>
                        <th>User & Role</th>
                        <th>Sensitive Action</th>
                        <th>Target</th>
                        <th>Old Value</th>
                        <th>New Value</th>
                    </tr>
                </thead>
                <tbody>
                    @forelse($logs as $log)
                        <tr>
                            <td>{{ $log->created_at->format('M d, Y h:i:s A') }}</td>
                            <td>
                                <strong>{{ $log->actor_name }}</strong><br>
                                <small style="color:#6b7280;">{{ $log->actor_role }}</small>
                            </td>
                            <td><span class="badge">{{ $log->action }}</span></td>
                            <td>{{ $log->target_type }} #{{ $log->target_id }}</td>
                            <td><span class="old-val">{{ $log->old_value ?? 'N/A' }}</span></td>
                            <td><span class="new-val">{{ $log->new_value ?? 'N/A' }}</span></td>
                        </tr>
                    @empty
                        <tr>
                            <td colspan="6" style="text-align:center; padding:1.5rem;">No audit records match your filter criteria.</td>
                        </tr>
                    @endforelse
                </tbody>
            </table>
        </div>
    </div>
</body>
</html>