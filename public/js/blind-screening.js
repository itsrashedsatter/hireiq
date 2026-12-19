document.addEventListener('DOMContentLoaded', () => {
  const filters = {
    job_posting_id: 'All',
    status: 'All',
    mask_state: 'all'
  };

  let cachedUsers = [];
  let cachedJobs = [];

  // DOM Elements
  const screenerActorSelect = document.getElementById('screenerActorSelect');
  const metricBlindJobs = document.getElementById('metricBlindJobs');
  const metricMaskedApps = document.getElementById('metricMaskedApps');
  const metricRevealedApps = document.getElementById('metricRevealedApps');
  const metricShortlistedApps = document.getElementById('metricShortlistedApps');

  const jobsToggleGrid = document.getElementById('jobsToggleGrid');
  const screenJobFilter = document.getElementById('screenJobFilter');
  const screenStatusFilter = document.getElementById('screenStatusFilter');
  const screenMaskFilter = document.getElementById('screenMaskFilter');
  const screeningAppsGrid = document.getElementById('screeningAppsGrid');

  // Manual Reveal Modal
  const revealModal = document.getElementById('revealModal');
  const btnCloseRevealModal = document.getElementById('btnCloseRevealModal');
  const btnCancelReveal = document.getElementById('btnCancelReveal');
  const revealForm = document.getElementById('revealForm');
  const revealAppId = document.getElementById('revealAppId');
  const revealReason = document.getElementById('revealReason');

  init();

  async function init() {
    bindEvents();
    await loadActors();
    await refreshAll();
  }

  function bindEvents() {
    screenJobFilter.addEventListener('change', (e) => {
      filters.job_posting_id = e.target.value;
      loadApplications();
    });

    screenStatusFilter.addEventListener('change', (e) => {
      filters.status = e.target.value;
      loadApplications();
    });

    screenMaskFilter.addEventListener('change', (e) => {
      filters.mask_state = e.target.value;
      loadApplications();
    });

    btnCloseRevealModal.addEventListener('click', () => revealModal.classList.remove('active'));
    btnCancelReveal.addEventListener('click', () => revealModal.classList.remove('active'));
    revealModal.addEventListener('click', (e) => {
      if (e.target === revealModal) revealModal.classList.remove('active');
    });

    revealForm.addEventListener('submit', handleManualRevealSubmit);
  }

  function getActiveActor() {
    const selected = cachedUsers.find(u => u.id === screenerActorSelect.value);
    return selected || { id: 'USR-102', name: 'Elena Rostova', role: 'HR Manager' };
  }

  async function loadActors() {
    try {
      const res = await fetch('/api/audit-logs/users');
      const json = await res.json();
      if (json.success && json.data.length > 0) {
        cachedUsers = json.data;
        screenerActorSelect.innerHTML = '';
        cachedUsers.forEach(u => {
          const opt = document.createElement('option');
          opt.value = u.id;
          opt.textContent = `${u.name} (${u.role})`;
          if (u.id === 'USR-102') opt.selected = true;
          screenerActorSelect.appendChild(opt);
        });
      }
    } catch (err) {
      console.error('Failed to load actors:', err);
    }
  }

  async function refreshAll() {
    await Promise.all([loadMetrics(), loadJobs(), loadApplications()]);
  }

  async function loadMetrics() {
    try {
      const res = await fetch('/api/blind-screening/metrics');
      const json = await res.json();
      if (json.success) {
        const m = json.data;
        metricBlindJobs.textContent = `${m.blind_enabled_jobs} / ${m.total_jobs}`;
        metricMaskedApps.textContent = m.masked_applications;
        metricRevealedApps.textContent = m.revealed_applications;
        metricShortlistedApps.textContent = m.shortlisted_applications;
      }
    } catch (err) {
      console.error('Error loading blind metrics:', err);
    }
  }

  async function loadJobs() {
    try {
      const res = await fetch('/api/blind-screening/jobs');
      const json = await res.json();
      if (!json.success) return;

      cachedJobs = json.data;
      const previousJobFilter = screenJobFilter.value;
      screenJobFilter.innerHTML = '<option value="All">All Job Postings</option>';
      cachedJobs.forEach(job => {
        const opt = document.createElement('option');
        opt.value = job.id;
        opt.textContent = `[${job.id}] ${job.title} ${job.blind_screening ? '🕶️' : ''}`;
        screenJobFilter.appendChild(opt);
      });
      if (previousJobFilter) screenJobFilter.value = previousJobFilter;

      jobsToggleGrid.innerHTML = '';
      cachedJobs.forEach(job => {
        const card = document.createElement('div');
        card.className = `job-toggle-card ${job.blind_screening ? 'blind-on' : ''}`;
        card.innerHTML = `
          <div>
            <div style="font-size: 0.72rem; font-weight: 700; color: var(--primary);">${escapeHtml(job.id)} &bull; ${escapeHtml(job.department)}</div>
            <div style="font-weight: 700; color: var(--neutral-900); font-size: 0.92rem;">${escapeHtml(job.title)}</div>
            <div style="font-size: 0.76rem; color: var(--neutral-600); margin-top: 0.25rem;">
              ${job.total_applications} applicant(s) &bull;
              <strong>${job.masked_count} masked</strong> &bull;
              ${job.blind_screening ? '<span style="color:#6b21a8; font-weight:700;">Blind ON</span>' : '<span style="color:var(--neutral-500);">Blind OFF</span>'}
            </div>
          </div>
          <label class="switch" title="Toggle Blind Screening Mode for ${escapeHtml(job.title)}">
            <input type="checkbox" class="job-blind-checkbox" ${job.blind_screening ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        `;

        card.querySelector('.job-blind-checkbox').addEventListener('change', async (e) => {
          const enabled = e.target.checked;
          await toggleJobBlindMode(job.id, enabled);
        });

        jobsToggleGrid.appendChild(card);
      });
    } catch (err) {
      console.error('Error loading jobs:', err);
    }
  }

  async function toggleJobBlindMode(jobId, enabled) {
    const actor = getActiveActor();
    try {
      const res = await fetch(`/api/blind-screening/jobs/${encodeURIComponent(jobId)}/toggle`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blind_screening: enabled,
          actor_name: actor.name,
          actor_role: actor.role,
          actor_id: actor.id
        })
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast(`${json.message} (Audit ${json.audit_log.id})`, 'success');
        await refreshAll();
      } else {
        showToast(json.message || 'Could not toggle blind screening', 'error');
        await loadJobs();
      }
    } catch (err) {
      showToast('Network error toggling blind mode', 'error');
      await loadJobs();
    }
  }

  async function loadApplications() {
    try {
      screeningAppsGrid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:2rem;">Loading screening queue...</div>';
      const params = new URLSearchParams();
      if (filters.job_posting_id !== 'All') params.append('job_posting_id', filters.job_posting_id);
      if (filters.status !== 'All') params.append('status', filters.status);
      if (filters.mask_state !== 'all') params.append('mask_state', filters.mask_state);

      const res = await fetch(`/api/blind-screening/applications?${params.toString()}`);
      const json = await res.json();

      if (!json.success || json.data.length === 0) {
        screeningAppsGrid.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">🕶️</div>
            <h3 class="empty-title">No Applications Match Filter</h3>
            <p class="empty-text">Adjust job, stage, or privacy state filters to view candidate files.</p>
          </div>
        `;
        return;
      }

      screeningAppsGrid.innerHTML = '';
      json.data.forEach(app => screeningAppsGrid.appendChild(renderApplicationCard(app)));
    } catch (err) {
      console.error('Error loading screening applications:', err);
      screeningAppsGrid.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:var(--danger);">Failed to load applications.</div>';
    }
  }

  function renderApplicationCard(app) {
    const card = document.createElement('div');
    card.className = 'posting-card';

    const avatarHtml = app.is_masked
      ? '<div class="cand-avatar-masked" title="Photo hidden by Blind Screening">🕶️</div>'
      : app.photo_url
        ? `<img class="cand-avatar-img" src="${escapeHtml(app.photo_url)}" alt="${escapeHtml(app.display_name)}">`
        : '<div class="cand-avatar-masked" style="background: var(--primary);">👤</div>';

    const privacyBadge = app.is_masked
      ? '<span class="meta-chip blind-badge">🔒 PII Masked (Blind Active)</span>'
      : app.blind_screening
        ? '<span class="meta-chip" style="background:#ecfdf5; color:#065f46; border:1px solid #a7f3d0;">👁️ Identity Revealed</span>'
        : '<span class="meta-chip">🔓 Standard Screening (Blind OFF)</span>';

    const statusBadgeClass =
      app.status === 'Rejected'
        ? 'status-closed'
        : app.status === 'Applied' || app.status === 'Screening'
          ? 'status-paused'
          : 'status-published';
    const dotClass =
      app.status === 'Rejected'
        ? 'dot-closed'
        : app.status === 'Applied' || app.status === 'Screening'
          ? 'dot-paused'
          : 'dot-published';

    const piiVal = (val) =>
      app.is_masked
        ? '<span class="pii-val-hidden">Hidden</span>'
        : `<span style="font-weight: 600; color: var(--neutral-800);">${escapeHtml(val)}</span>`;

    const skillsHtml = (app.skills || [])
      .map(s => `<span class="skill-tag skill-weight-4">${escapeHtml(s)}</span>`)
      .join('');

    const canShortlist = !['Shortlisted', 'Interview', 'Offer', 'Hired'].includes(app.status);
    const canReject = app.status !== 'Rejected' && app.status !== 'Hired';

    card.innerHTML = `
      <div class="card-top">
        <div class="cand-header" style="margin-bottom: 0;">
          ${avatarHtml}
          <div>
            <div style="font-size: 0.74rem; font-weight: 700; color: var(--primary);">${escapeHtml(app.id)} &bull; ${escapeHtml(app.job_posting_id)}</div>
            <h3 class="card-title">${escapeHtml(app.display_name)}</h3>
            <div style="font-size: 0.8rem; color: var(--neutral-500);">${escapeHtml(app.job_title)} (${escapeHtml(app.department)})</div>
          </div>
        </div>
        <span class="status-badge ${statusBadgeClass}">
          <span class="status-dot ${dotClass}"></span> ${escapeHtml(app.status)}
        </span>
      </div>

      <div class="card-meta-chips" style="margin-top: 0.7rem;">
        ${privacyBadge}
        <span class="meta-chip">🎓 ${escapeHtml(app.experience_years)} yrs exp</span>
        <span class="meta-chip">📎 ${escapeHtml(app.resume_file_name)}</span>
      </div>

      <div class="pii-grid ${app.is_masked ? 'masked' : ''}">
        <div><div class="pii-label">Photo</div>${app.is_masked ? '<span class="pii-val-hidden">Hidden</span>' : '<span style="color:#065f46; font-weight:600;">Visible</span>'}</div>
        <div><div class="pii-label">Gender / Age</div>${app.is_masked ? '<span class="pii-val-hidden">Hidden</span>' : `<span style="font-weight:600;">${escapeHtml(app.gender)} / ${escapeHtml(app.age)}</span>`}</div>
        <div><div class="pii-label">Email</div>${piiVal(app.email)}</div>
        <div><div class="pii-label">Phone</div>${piiVal(app.phone)}</div>
      </div>

      <div style="font-size: 0.82rem; color: var(--neutral-700); margin-bottom: 0.65rem;">
        <strong>Education:</strong> ${escapeHtml(app.education)}
      </div>

      <p class="card-description">${escapeHtml(app.cover_letter || 'No cover letter provided.')}</p>

      <div class="skills-block">
        <div class="skills-heading"><span>Objective Candidate Skills</span><span>Always Visible</span></div>
        <div class="skills-tags-wrap">${skillsHtml || '<span style="font-size:0.78rem; color:var(--neutral-400);">No skills listed</span>'}</div>
      </div>

      ${app.identity_revealed && app.revealed_by
        ? `<div style="font-size: 0.76rem; color: #065f46; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 0.45rem 0.65rem; border-radius: var(--radius-sm); margin-bottom: 0.75rem;">
             👁️ Revealed by <strong>${escapeHtml(app.revealed_by)}</strong> &mdash; ${escapeHtml(app.reveal_reason || 'Audited reveal')}
           </div>`
        : ''}

      <div class="card-actions" style="flex-wrap: wrap;">
        ${canShortlist
          ? `<button type="button" class="btn-card btn-shortlist btn-action-shortlist">⭐ ${app.is_masked ? 'Shortlist & Auto-Reveal' : 'Shortlist'}</button>`
          : ''}
        ${app.is_masked
          ? '<button type="button" class="btn-card btn-reveal btn-action-reveal">👁️ Manual Reveal</button>'
          : ''}
        ${canReject
          ? `<button type="button" class="btn-card btn-card-danger btn-action-reject" style="margin-left: auto;">✖️ Reject${app.is_masked ? ' (Blind)' : ''}</button>`
          : ''}
      </div>
    `;

    const shortlistBtn = card.querySelector('.btn-action-shortlist');
    if (shortlistBtn) {
      shortlistBtn.addEventListener('click', () => shortlistApplication(app.id));
    }

    const revealBtn = card.querySelector('.btn-action-reveal');
    if (revealBtn) {
      revealBtn.addEventListener('click', () => openRevealModal(app.id));
    }

    const rejectBtn = card.querySelector('.btn-action-reject');
    if (rejectBtn) {
      rejectBtn.addEventListener('click', () => rejectApplication(app.id));
    }

    return card;
  }

  function openRevealModal(appId) {
    revealAppId.value = appId;
    revealReason.value = '';
    revealModal.classList.add('active');
  }

  async function handleManualRevealSubmit(e) {
    e.preventDefault();
    const appId = revealAppId.value;
    const reason = revealReason.value.trim();
    const actor = getActiveActor();

    try {
      const res = await fetch(`/api/blind-screening/applications/${encodeURIComponent(appId)}/reveal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actor_name: actor.name,
          actor_role: actor.role,
          actor_id: actor.id,
          reason
        })
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast(`${json.message} (${json.audit_log.id})`, 'success');
        revealModal.classList.remove('active');
        await refreshAll();
      } else {
        showToast(json.message || 'Reveal failed', 'error');
      }
    } catch (err) {
      showToast('Network error revealing identity', 'error');
    }
  }

  async function shortlistApplication(appId) {
    const actor = getActiveActor();
    try {
      const res = await fetch(`/api/blind-screening/applications/${encodeURIComponent(appId)}/shortlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actor_name: actor.name,
          actor_role: actor.role,
          actor_id: actor.id,
          note: 'Shortlisted after merit-based screening evaluation.'
        })
      });
      const json = await res.json();
      if (res.ok && json.success) {
        const ids = (json.audit_logs || []).map(l => l.id).join(', ');
        showToast(`${json.message} (${ids})`, 'success');
        await refreshAll();
      } else {
        showToast(json.message || 'Failed to shortlist application', 'error');
      }
    } catch (err) {
      showToast('Network error shortlisting candidate', 'error');
    }
  }

  async function rejectApplication(appId) {
    const actor = getActiveActor();
    try {
      const res = await fetch(`/api/blind-screening/applications/${encodeURIComponent(appId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Rejected',
          actor_name: actor.name,
          actor_role: actor.role,
          actor_id: actor.id,
          note: 'Rejected during objective screening review.'
        })
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast(`Application ${appId} rejected and logged in Audit Trail`, 'info');
        await refreshAll();
      } else {
        showToast(json.message || 'Failed to update status', 'error');
      }
    } catch (err) {
      showToast('Network error rejecting application', 'error');
    }
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span> <span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  function escapeHtml(str) {
    if (!str && str !== 0) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
});
