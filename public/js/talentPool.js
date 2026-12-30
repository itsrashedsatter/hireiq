/**
 * F15: Talent Pool & Past-Candidate Re-Matching — page script (View).
 * Author: M M Tariqul Islam Siam (23101118)
 */
document.addEventListener('DOMContentLoaded', () => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = iso => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const level = score => (score >= 75 ? 'high' : score >= 50 ? 'mid' : 'low');
  const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const state = { pool: [], jobs: [], openForm: null };

  const SOURCE_LABEL = { Rejected: 'Rejected', Withdrawn: 'Withdrew', Manual: 'Added by hand' };

  /* ------------------------------ tabs ------------------------------ */

  function showTab(name) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    $('tab-pool').hidden = name !== 'pool';
    $('tab-match').hidden = name !== 'match';
  }

  /* --------------------------- pool list --------------------------- */

  async function loadPool() {
    const res = await MatchApi.pool({ status: $('poolStatus').value, source: $('poolSource').value, search: $('poolSearch').value.trim() });
    if (!res.success) return toast(res.message, 'error');
    state.pool = res.data;
    const m = res.metrics;
    $('mActive').textContent = m.active;
    $('mReengaged').textContent = m.reengaged;
    $('mInvited').textContent = m.invited;
    $('mRemoved').textContent = m.removed;
    renderPool();
  }

  function pastApps(apps) {
    if (!apps.length) return '<span>No applications</span>';
    return apps.map(a => `<span>${esc(a.job_title)} · <span class="stage-pill stage-${esc(a.stage.toLowerCase())}">${esc(a.stage)}</span> ${fmtDate(a.applied_at)}</span>`).join('');
  }

  function renderPool() {
    if (!state.pool.length) {
      $('poolList').innerHTML = emptyState('🌱', 'Nobody here yet', 'Candidates join automatically when their last open application is rejected or withdrawn. You can also add someone by hand.');
      return;
    }
    $('poolList').innerHTML = state.pool.map(e => {
      const c = e.candidate;
      const statusChip = e.status === 'Active' ? '' : `<span class="chip ${e.status === 'Removed' ? 'chip-review' : 'chip-manual'}">${esc(e.status)}${e.do_not_contact ? ' · do not contact' : ''}</span>`;
      const form = state.openForm === e.id ? `
        <div class="inline-form">
          <input type="text" class="form-input" id="removeReason" maxlength="500" placeholder="Why remove? (optional)">
          <label class="toggle"><input type="checkbox" id="removeDnc"> Do not contact again</label>
          <button type="button" class="btn-card btn-card-danger" data-confirm-remove="${esc(e.id)}">Remove</button>
          <button type="button" class="btn-card" data-cancel-remove>Cancel</button>
        </div>` : '';
      return `
        <article class="pool-card">
          <div class="pool-main">
            <div class="pool-head">
              <a class="cand-name" href="/candidates.html#${esc(c.id)}">${esc(c.full_name || c.id)}</a>
              <span class="chip chip-pool">🌱 ${esc(SOURCE_LABEL[e.source] || e.source)}${e.source_job_title ? ` · ${esc(e.source_job_title)}` : ''}</span>
              ${statusChip}
            </div>
            <span class="pool-meta">${esc(c.headline || '')}${c.location ? ` · ${esc(c.location)}` : ''} · ${c.experience_years} yrs · ${esc(c.education_level || 'Education not found')}</span>
            ${e.note ? `<span class="pool-meta">📝 ${esc(e.note)}</span>` : ''}
            <div class="tag-list">${c.skills.slice(0, 10).map(s => `<span class="skill-tag">${esc(s)}</span>`).join('')}${c.skills.length > 10 ? `<span class="chip">+${c.skills.length - 10}</span>` : ''}</div>
            <div class="past-apps">${pastApps(e.applications)}</div>
          </div>
          <div class="pool-side">
            <span class="pool-meta">In pool since ${fmtDate(e.added_at)}</span>
            ${e.last_matched_at ? `<span class="pool-meta">Last re-matched ${fmtDate(e.last_matched_at)}</span>` : ''}
            ${e.status !== 'Removed' ? `<button type="button" class="btn-card" data-remove="${esc(e.id)}">Remove</button>` : ''}
          </div>
          ${form}
        </article>`;
    }).join('');

    $('poolList').querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => { state.openForm = b.dataset.remove; renderPool(); $('removeReason').focus(); }));
    $('poolList').querySelectorAll('[data-cancel-remove]').forEach(b => b.addEventListener('click', () => { state.openForm = null; renderPool(); }));
    $('poolList').querySelectorAll('[data-confirm-remove]').forEach(b => b.addEventListener('click', async () => {
      const res = await MatchApi.removeFromPool(b.dataset.confirmRemove, { reason: $('removeReason').value.trim() || undefined, do_not_contact: $('removeDnc').checked });
      if (!res.success) return toast(res.message, 'error');
      state.openForm = null;
      toast(res.message, 'success');
      refreshAll();
    }));
  }

  /* --------------------------- add by hand --------------------------- */

  async function searchToAdd() {
    const q = $('addSearch').value.trim();
    if (!q) { $('addResults').innerHTML = ''; return; }
    const res = await MatchApi.candidates({ search: q });
    if (!res.success) return toast(res.message, 'error');
    $('addResults').innerHTML = res.data.length
      ? res.data.map(c => `<li><span><strong>${esc(c.full_name || c.id)}</strong> · ${esc(c.headline || '')} · ${c.total_experience_years} yrs</span><button type="button" class="btn-card btn-card-primary" data-add="${esc(c.id)}">Add</button></li>`).join('')
      : '<li>No candidates found</li>';
    $('addResults').querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', async () => {
      const res2 = await MatchApi.addToPool(b.dataset.add, $('addNote').value.trim() || undefined);
      if (!res2.success) return toast(res2.message, 'error');
      toast(res2.message, 'success');
      $('addSearch').value = '';
      $('addNote').value = '';
      $('addResults').innerHTML = '';
      refreshAll();
    }));
  }

  /* -------------------------- opportunities -------------------------- */

  async function loadOpportunities() {
    $('oppStrip').innerHTML = '<span class="rule-note">Scoring the pool against open jobs…</span>';
    const res = await MatchApi.opportunities(70);
    if (!res.success) { $('oppStrip').innerHTML = ''; return toast(res.message, 'error'); }
    $('oppStrip').innerHTML = res.data.length
      ? res.data.map(o => `
        <button type="button" class="opp-card" data-opp="${esc(o.job.id)}">
          <span class="opp-count">${o.matches}</span>
          <span class="opp-title">${esc(o.job.title)}</span>
          <span class="opp-top">${esc(o.job.id)} · ${esc(o.job.status)}</span>
          <span class="opp-top">${o.top.length ? o.top.map(t => `${esc(t.full_name)} (${t.score})`).join(', ') : 'No strong matches yet'}</span>
        </button>`).join('')
      : '<span class="rule-note">No open jobs right now. Re-matching still works for closed jobs, but you can only invite candidates to open ones.</span>';
    $('oppStrip').querySelectorAll('[data-opp]').forEach(b => b.addEventListener('click', () => {
      $('matchJob').value = b.dataset.opp;
      showTab('match');
      rematch();
    }));
  }

  /* ---------------------------- re-match ---------------------------- */

  async function loadJobs() {
    const res = await MatchApi.rankingJobs();
    if (!res.success) return;
    // Open jobs first, since only they can take new applications
    state.jobs = res.data.sort((a, b) => (a.status === 'Closed') - (b.status === 'Closed') || a.id.localeCompare(b.id));
    $('matchJob').innerHTML = state.jobs.map(j => `<option value="${esc(j.id)}">${esc(j.id)} · ${esc(j.title)} (${esc(j.status)})</option>`).join('');
  }

  async function rematch() {
    const jobId = $('matchJob').value;
    if (!jobId) return;
    $('matchList').innerHTML = '<div class="empty-state"><div class="empty-icon">⏳</div><p class="empty-text">Scoring pool members with the F5 engine…</p></div>';
    const res = await MatchApi.rematch(jobId, { min_score: $('minScore').value, include_dismissed: $('showDismissed').checked });
    if (!res.success) {
      $('matchList').innerHTML = '';
      return toast(res.message, 'error');
    }
    const d = res.data;
    const notes = [];
    if (!d.can_invite) notes.push(`<div class="notice">${esc(d.job.title)} is closed, so nobody can be invited. Re-open it in Job Postings (F2) first.</div>`);
    if (!d.job.skills.length) notes.push('<div class="notice">This job has no required skills, so scores are unreliable.</div>');
    notes.push(`<div class="notice notice-info">${d.pool_size} people in the pool · ${d.already_applied} already applied to this job and are left out · showing scores of ${d.min_score} or more.</div>`);
    $('matchNotice').innerHTML = `<div style="margin-bottom:0.75rem;display:grid;gap:0.5rem">${notes.join('')}</div>`;

    if (!d.suggestions.length) {
      $('matchList').innerHTML = emptyState('🔍', 'No matches at this score', 'Lower the minimum score, or add more past candidates to the pool.');
      return;
    }
    $('matchList').innerHTML = d.suggestions.map(s => {
      const actions = s.status === 'Invited'
        ? '<span class="chip chip-auto">✉️ Invited</span>'
        : s.status === 'Dismissed'
          ? `<span class="chip">Dismissed${s.dismissed_reason ? `: ${esc(s.dismissed_reason)}` : ''}</span>`
          : `<button type="button" class="btn-card btn-card-primary" data-invite="${esc(s.candidate_id)}" ${d.can_invite ? '' : 'disabled'}>Invite to apply</button>
             <button type="button" class="btn-card" data-dismiss="${esc(s.candidate_id)}">Dismiss</button>`;
      return `
        <article class="pool-card">
          <div class="pool-main">
            <div class="pool-head">
              <a class="cand-name" href="/candidates.html#${esc(s.candidate_id)}">${esc(s.full_name || s.candidate_id)}</a>
              <span class="chip chip-pool">🌱 ${esc(SOURCE_LABEL[s.pool_source] || s.pool_source)}</span>
              ${s.needs_review ? `<span class="chip chip-review" title="${esc(s.warnings.join('; '))}">Needs review</span>` : ''}
            </div>
            <span class="pool-meta">${esc(s.headline || '')} · ${s.experience_years} yrs · ${esc(s.education_level || 'Education not found')}</span>
            <div class="tag-list">
              ${s.matched_skills.map(k => `<span class="skill-tag skill-hit">✓ ${esc(k.skill_name)}</span>`).join('')}
              ${s.missing_skills.map(k => `<span class="skill-tag skill-miss">✗ ${esc(k.skill_name)}</span>`).join('')}
            </div>
            <div class="past-apps">${pastApps(s.past_applications)}</div>
          </div>
          <div class="pool-side score-cell">
            <div class="score-top"><span class="score-big ${level(s.score)}">${s.score}</span><span class="cand-sub">/ 100</span></div>
            <div class="score-bar" style="width:140px"><div class="score-fill ${level(s.score)}" style="width:${Math.min(100, s.score)}%"></div></div>
            <div class="breakdown"><span>Skills ${s.breakdown.weighted_skill_score}</span><span>Text ${s.breakdown.tfidf_similarity}</span><span>Exp. ${s.breakdown.experience_score}</span><span>Edu. ${s.breakdown.education_score}</span></div>
            <div class="panel-actions">${actions}</div>
          </div>
        </article>`;
    }).join('');

    $('matchList').querySelectorAll('[data-invite]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      const r = await MatchApi.invite(jobId, b.dataset.invite);
      if (!r.success) { b.disabled = false; return toast(r.message, 'error'); }
      toast(r.message, 'success');
      rematch();
      loadPool();
    }));
    $('matchList').querySelectorAll('[data-dismiss]').forEach(b => b.addEventListener('click', async () => {
      const r = await MatchApi.dismiss(jobId, b.dataset.dismiss);
      if (!r.success) return toast(r.message, 'error');
      toast(r.message, 'success');
      rematch();
    }));
  }

  /* ------------------------------ misc ------------------------------ */

  function refreshAll() {
    loadPool();
    loadOpportunities();
  }

  function emptyState(icon, title, text) {
    return `<div class="empty-state"><div class="empty-icon">${icon}</div><h3 class="empty-title">${esc(title)}</h3><p class="empty-text">${esc(text)}</p></div>`;
  }

  function toast(message, type = 'info') {
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<span>${icons[type] || 'ℹ️'}</span> <span>${esc(message)}</span>`;
    $('toastContainer').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.3s ease'; setTimeout(() => el.remove(), 300); }, 3500);
  }

  document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('poolSearch').addEventListener('input', debounce(loadPool));
  $('poolStatus').addEventListener('change', loadPool);
  $('poolSource').addEventListener('change', loadPool);
  $('btnShowAdd').addEventListener('click', () => { $('addPanel').hidden = !$('addPanel').hidden; if (!$('addPanel').hidden) $('addSearch').focus(); });
  $('addSearch').addEventListener('input', debounce(searchToAdd));
  $('btnSync').addEventListener('click', async () => {
    const res = await MatchApi.syncPool();
    if (!res.success) return toast(res.message, 'error');
    toast(res.message, 'success');
    refreshAll();
  });
  $('btnRematch').addEventListener('click', rematch);
  $('showDismissed').addEventListener('change', rematch);

  loadJobs();
  refreshAll();
});
