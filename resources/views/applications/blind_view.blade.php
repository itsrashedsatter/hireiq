<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>HireIQ - Blind Screening Mode (F7)</title>
    <style>
        * { box-sizing: border-box; font-family: 'Segoe UI', Tahoma, sans-serif; }
        body { margin: 0; background: #f3f4f6; color: #1f2937; }
        nav { background: #1e3a8a; color: #fff; padding: 1rem 2rem; display: flex; justify-content: space-between; align-items: center; }
        nav a { color: #fff; text-decoration: none; margin-left: 1.5rem; font-weight: 600; }
        .container { max-width: 1100px; margin: 2rem auto; padding: 0 1rem; }
        .card { background: #fff; border-radius: 8px; padding: 1.5rem; margin-bottom: 1.25rem; box-shadow: 0 2px 6px rgba(0,0,0,0.06); }
        .btn { background: #2563eb; color: #fff; padding: 0.5rem 1rem; border-radius: 6px; border: none; cursor: pointer; font-weight: 600; }
        .btn-warning { background: #d97706; }
        .btn-success { background: #16a34a; }
        .btn-dark { background: #374151; }
        .badge { display: inline-block; padding: 0.25rem 0.7rem; border-radius: 999px; font-size: 0.8rem; font-weight: 600; }
        .badge-blind { background: #1f2937; color: #f9fafb; }
        .badge-revealed { background: #dcfce7; color: #166534; }
        .redacted { background: #e5e7eb; color: #4b5563; padding: 0.2rem 0.5rem; border-radius: 4px; font-family: monospace; }
        .alert-success { background: #dcfce7; color: #166534; padding: 1rem; border-radius: 6px; margin-bottom: 1rem; border-left: 4px solid #16a34a; }
        select, input { padding: 0.5rem; border: 1px solid #d1d5db; border-radius: 6px; }
    </style>
</head>
<body>
    <nav>
        <div><strong>HireIQ</strong> | Blind Screening Mode (F7)</div>
        <div>
            <a href="{{ route('portal.index') }}">Job Portal (F3)</a>
            <a href="{{ route('blind.index') }}">Blind Screening (F7)</a>
            <a href="{{ route('audit.index') }}">Audit Trail (F20)</a>
        </div>
    </nav>

    <div class="container">
        @if(session('success'))
            <div class="alert-success">{{ session('success') }}</div>
        @endif

        <div class="card" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
            <form method="GET" action="{{ route('blind.index') }}" style="display:flex; gap:0.75rem; align-items:center;">
                <label><strong>Select Job Posting:</strong></label>
                <select name="job_id" onchange="this.form.submit()">
                    @foreach($jobs as $job)
                        <option value="{{ $job->id }}" {{ $selectedJob && $selectedJob->id == $job->id ? 'selected' : '' }}>
                            {{ $job->title }} ({{ $job->blind_screening ? 'Blind ON' : 'Blind OFF' }})
                        </option>
                    @endforeach
                </select>
            </form>

            @if($selectedJob)
                <form method="POST" action="{{ route('blind.toggle', $selectedJob->id) }}">
                    @csrf
                    <span class="badge {{ $selectedJob->blind_screening ? 'badge-blind' : 'badge-revealed' }}">
                        Per-Job Blind Option: {{ $selectedJob->blind_screening ? 'ENABLED' : 'DISABLED' }}
                    </span>
                    <button type="submit" class="btn btn-dark" style="margin-left:0.5rem;">
                        Toggle Blind Mode
                    </button>
                </form>
            @endif
        </div>

        @forelse($applications as $app)
            @php
                // Identity stays hidden if job has blind_screening ON AND candidate isn't shortlisted/revealed yet
                $isHidden = ($app->jobPosting->blind_screening ?? true) && !$app->identity_revealed && $app->status !== 'Shortlisted';
            @endphp

            <div class="card">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:1rem;">
                    <div>
                        @if($isHidden)
                            <h3 style="margin:0 0 0.5rem 0;">
                                Anonymous Candidate #{{ $app->id }}
                                <span class="badge badge-blind">Identity Masked</span>
                            </h3>
                            <p style="margin:0.35rem 0;">
                                <strong>Name:</strong> <span class="redacted">[HIDDEN UNTIL SHORTLISTED]</span> |
                                <strong>Photo:</strong> <span class="redacted">[HIDDEN]</span>
                            </p>
                            <p style="margin:0.35rem 0;">
                                <strong>Gender:</strong> <span class="redacted">[HIDDEN]</span> |
                                <strong>Age:</strong> <span class="redacted">[HIDDEN]</span> |
                                <strong>Contact:</strong> <span class="redacted">[EMAIL & PHONE MASKED]</span>
                            </p>
                        @else
                            <h3 style="margin:0 0 0.5rem 0;">
                                {{ $app->candidate_name }} (Candidate #{{ $app->id }})
                                <span class="badge badge-revealed">Identity Visible</span>
                            </h3>
                            <p style="margin:0.35rem 0;">
                                <strong>Email:</strong> {{ $app->email }} |
                                <strong>Phone:</strong> {{ $app->phone }}
                            </p>
                            <p style="margin:0.35rem 0;">
                                <strong>Gender:</strong> {{ $app->gender ?? 'Not specified' }} |
                                <strong>Age:</strong> {{ $app->age ?? 'Not specified' }} |
                                <strong>Photo:</strong> {{ $app->photo_path ? 'Uploaded' : 'Default Avatar' }}
                            </p>
                        @endif

                        <p style="margin:0.75rem 0 0.25rem 0; color:#374151;">
                            <strong>Qualifications / Cover Note (Always Visible for Fair Screening):</strong><br>
                            {{ $app->cover_letter ?? 'No cover note provided.' }}
                        </p>
                        <small style="color:#6b7280;">Current Stage: <strong>{{ $app->status }}</strong></small>
                    </div>

                    <div style="display:flex; flex-direction:column; gap:0.5rem; min-width:210px;">
                        @if($isHidden)
                            <form method="POST" action="{{ route('blind.reveal', $app->id) }}">
                                @csrf
                                <input type="text" name="actor_name" value="Screener - Siam" placeholder="Screener Name" style="width:100%; margin-bottom:0.4rem;" required>
                                <button type="submit" class="btn btn-warning" style="width:100%;">
                                    Reveal Identity (Logs Audit)
                                </button>
                            </form>
                        @endif

                        @if($app->status !== 'Shortlisted')
                            <form method="POST" action="{{ route('blind.shortlist', $app->id) }}">
                                @csrf
                                <input type="hidden" name="actor_name" value="Recruiter - Siam">
                                <button type="submit" class="btn btn-success" style="width:100%;">
                                    Shortlist Candidate
                                </button>
                            </form>
                        @endif
                    </div>
                </div>
            </div>
        @empty
            <div class="card">No applications found for this job posting.</div>
        @endforelse
    </div>
</body>
</html>