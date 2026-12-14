@extends('layouts.app')

@section('title', 'Applicant Pipeline (Kanban)')

@section('content')
<div class="page-header">
    <div>
        <h1>Applicant Pipeline (Kanban) Management — F8</h1>
        <p class="subtitle">Drag and drop candidates across stages. Allowed stage transitions are enforced and every move records the timestamp and user.</p>
    </div>
    <div class="actions-row">
        <a href="{{ route('interviews.index') }}" class="btn btn-outline">Go to Interview Calendar (F9) &rarr;</a>
    </div>
</div>

<!-- Job Selector & Transition Rule Legend -->
<div class="panel">
    <div class="grid-2" style="align-items:end;">
        <form method="GET" action="{{ route('pipeline.index') }}" style="margin:0;">
            <label class="field-label" style="margin-bottom:0;">
                Select Job Posting Pipeline
                <select name="job_posting_id" onchange="this.form.submit()">
                    @forelse($jobPostings as $job)
                        <option value="{{ $job->id }}" {{ $selectedJob?->id === $job->id ? 'selected' : '' }}>
                            {{ $job->title }} ({{ $job->department }} &bull; {{ $job->applications_count }} applicants)
                        </option>
                    @empty
                        <option value="">No job postings available</option>
                    @endforelse
                </select>
            </label>
        </form>

        <div style="font-size:0.84rem; color:#475569; background:#f8fafc; padding:10px 12px; border-radius:8px; border:1px solid #e2e8f0;">
            <strong>Allowed Pipeline Flow:</strong><br>
            Applied &rarr; Screening / Rejected &bull;
            Screening &rarr; Applied / Interview / Rejected &bull;
            Interview &rarr; Screening / Offer / Rejected &bull;
            Offer &rarr; Interview / Hired / Rejected
        </div>
    </div>
</div>

<div id="kanbanAlert" class="alert" style="display:none;"></div>

@if($selectedJob)
    <!-- 6-Column Drag-and-Drop Kanban Board -->
    <div class="kanban-board" id="kanbanBoard">
        @foreach($stages as $stage)
            @php $cards = $board->get($stage, collect()); @endphp
            <div class="kanban-column" data-stage="{{ $stage }}">
                <div class="kanban-col-header">
                    <span>{{ $stage }}</span>
                    <span class="badge" id="count-{{ $stage }}">{{ $cards->count() }}</span>
                </div>

                <div class="kanban-cards" data-stage-drop="{{ $stage }}">
                    @forelse($cards as $app)
                        @php
                            $lastMove = $app->stageHistories->first();
                            $allowedNext = $app->allowedNextStages();
                        @endphp
                        <div class="kanban-card"
                             draggable="{{ empty($allowedNext) ? 'false' : 'true' }}"
                             data-app-id="{{ $app->id }}"
                             data-current-stage="{{ $app->status }}"
                             data-allowed-next='@json($allowedNext)'>
                            <div class="kanban-card-title">{{ $app->displayCandidateName() }}</div>
                            <div class="kanban-card-meta">{{ $app->displayContactSummary() }}</div>

                            <div style="margin-top:6px;">
                                <span class="badge">{{ $app->status }}</span>
                                @if($app->isIdentityHidden())
                                    <span class="badge badge-rescheduled">Blind Mode</span>
                                @endif
                            </div>

                            @if($lastMove)
                                <div style="font-size:0.74rem; color:#64748b; margin-top:6px;">
                                    Last moved by <strong>{{ $lastMove->mover?->name ?? 'System' }}</strong><br>
                                    {{ $lastMove->moved_at->format('d M Y H:i') }}
                                </div>
                            @endif

                            @if(!empty($allowedNext))
                                <form method="POST" action="{{ route('pipeline.move', $app) }}" class="kanban-move-row">
                                    @csrf
                                    @method('PATCH')
                                    <select name="to_stage" required>
                                        @foreach($allowedNext as $nextStage)
                                            <option value="{{ $nextStage }}">&rarr; {{ $nextStage }}</option>
                                        @endforeach
                                    </select>
                                    <button type="submit" class="btn btn-sm">Move</button>
                                </form>
                            @else
                                <div style="font-size:0.75rem; color:#15803d; font-weight:600; margin-top:8px;">
                                    Terminal Stage
                                </div>
                            @endif
                        </div>
                    @empty
                        <div class="kanban-empty" style="font-size:0.82rem; color:#94a3b8; text-align:center; padding:18px 8px;">
                            Drop candidate here
                        </div>
                    @endforelse
                </div>
            </div>
        @endforeach
    </div>

    <!-- Stage Movement Audit History -->
    <div class="panel" style="margin-top:20px;">
        <h3 style="margin-top:0;">Stage Movement Log — {{ $selectedJob->title }}</h3>
        <table>
            <thead>
                <tr>
                    <th>Time</th>
                    <th>Candidate</th>
                    <th>Transition</th>
                    <th>Moved By</th>
                    <th>Notes</th>
                </tr>
            </thead>
            <tbody id="historyTableBody">
                @forelse($recentHistories as $hist)
                    <tr>
                        <td>{{ $hist->moved_at->format('d M Y H:i:s') }}</td>
                        <td><strong>{{ $hist->application?->displayCandidateName() ?? 'Application #' . $hist->application_id }}</strong></td>
                        <td>
                            <span class="badge">{{ $hist->from_stage }}</span>
                            &rarr;
                            <span class="badge badge-scheduled">{{ $hist->to_stage }}</span>
                        </td>
                        <td>{{ $hist->mover?->name ?? 'System' }}</td>
                        <td>{{ $hist->notes ?: '—' }}</td>
                    </tr>
                @empty
                    <tr>
                        <td colspan="5" style="text-align:center; color:#64748b;">No stage movements recorded for this job posting yet.</td>
                    </tr>
                @endforelse
            </tbody>
        </table>
    </div>
@else
    <div class="panel">No job postings found. Please seed or create a job posting first.</div>
@endif

<script>
    const csrfToken = document.querySelector('meta[name="csrf-token"]').getAttribute('content');
    let draggedCard = null;

    function showKanbanAlert(message, isError = false) {
        const box = document.getElementById('kanbanAlert');
        box.className = isError ? 'alert alert-error' : 'alert alert-success';
        box.textContent = message;
        box.style.display = 'block';
    }

    document.querySelectorAll('.kanban-card[draggable="true"]').forEach(card => {
        card.addEventListener('dragstart', (e) => {
            draggedCard = card;
            card.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', card.dataset.appId);
        });

        card.addEventListener('dragend', () => {
            card.classList.remove('dragging');
            draggedCard = null;
            document.querySelectorAll('.kanban-column').forEach(col => {
                col.classList.remove('drag-over', 'drag-invalid');
            });
        });
    });

    document.querySelectorAll('.kanban-column').forEach(column => {
        column.addEventListener('dragover', (e) => {
            if (!draggedCard) return;
            e.preventDefault();
            const targetStage = column.dataset.stage;
            const allowed = JSON.parse(draggedCard.dataset.allowedNext || '[]');
            const currentStage = draggedCard.dataset.currentStage;

            column.classList.remove('drag-over', 'drag-invalid');
            if (targetStage === currentStage || allowed.includes(targetStage)) {
                column.classList.add('drag-over');
            } else {
                column.classList.add('drag-invalid');
            }
        });

        column.addEventListener('dragleave', () => {
            column.classList.remove('drag-over', 'drag-invalid');
        });

        column.addEventListener('drop', async (e) => {
            e.preventDefault();
            column.classList.remove('drag-over', 'drag-invalid');
            if (!draggedCard) return;

            const appId = draggedCard.dataset.appId;
            const currentStage = draggedCard.dataset.currentStage;
            const targetStage = column.dataset.stage;

            if (targetStage === currentStage) return;

            try {
                const response = await fetch(`/pipeline/applications/${appId}/move`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                        'X-CSRF-TOKEN': csrfToken
                    },
                    body: JSON.stringify({ to_stage: targetStage })
                });

                const result = await response.json();

                if (!response.ok || !result.success) {
                    showKanbanAlert(result.message || 'Move rejected by pipeline rules.', true);
                    return;
                }

                showKanbanAlert(result.message, false);
                window.location.reload();
            } catch (err) {
                showKanbanAlert('Network error while moving candidate.', true);
            }
        });
    });
</script>
@endsection
