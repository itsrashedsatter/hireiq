// F14: Candidate Profile, Search & History — page controller (View helper)
// Author: M M Tariqul Islam Siam (23101118)
document.addEventListener('DOMContentLoaded', () => {
  const STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected', 'Withdrawn'];
  const EVENT_LABELS = {
    profile_created: ['🆕', 'Profile created'],
    resume_added: ['📄', 'Resume added'],
    resume_updated: ['✏️', 'Resume updated'],
    resume_removed: ['🗑️', 'Resume removed'],
    application_created: ['📨', 'Applied'],
    application_resubmitted: ['🔁', 'Resubmitted'],
    stage_changed: ['➡️', 'Stage changed'],
    profile_updated: ['👤', 'Profile edited'],
    tags_updated: ['🏷️', 'Tags'],
    profiles_merged: ['🔗', 'Profiles merged'],
    note_added: ['💬', 'Note']
  };
  const EDIT_FIELDS = [
    ['full_name', 'Full name'], ['email', 'Email'], ['phone', 'Phone'], ['location', 'Location'],
    ['headline', 'Headline'], ['linkedin', 'LinkedIn'], ['github', 'GitHub'], ['portfolio', 'Portfolio']
  ];

  const state = {
    filters: { search: '', skills: [], min_experience: '', max_experience: '', education_level: '', stage: 'All', job_posting_id: 'All', tag: 'All', location: '', sort: '', page: 1, limit: 10 },
    jobs: [],
    profile: null,
    tab: 'overview',
    timelineType: 'All',
    editTags: [],
    pendingMerge: null
  };

  const $ = id => document.getElementById(id);
  const modal = $('profileModal');
  const body = $('profileBody');

  init();

  async function init() {
    setupFilters();
    setupModal();
    await Promise.all([loadJobs(), loadMetrics()]);
    await loadCandidates();
    openFromHash();
    window.addEventListener('hashchange', openFromHash);
  }

  /* ---------------- Data ---------------- */

  async function loadJobs() {
    const res = await API.getPostings();
    state.jobs = res.success ? res.data : [];
    $('jobFilter').insertAdjacentHTML('beforeend', state.jobs.map(j => `<option value="${esc(j.id)}">${esc(j.id)} — ${esc(j.title)}</option>`).join(''));
  }

  async function loadMetrics() {
    const res = await CandidateAPI.getMetrics();
    if (!res.success) return;
    const m = res.data;
    $('metricTotal').textContent = m.total_candidates;
    $('metricNew').textContent = m.new_last_30_days;
    $('metricRepeat').textContent = m.repeat_applicants;
    $('metricOpen').textContent = m.open_applications;

    $('skillList').innerHTML = m.top_skills.map(s => `<option value="${esc(s.name)}">`).join('');
    const tagSel = $('tagFilter');
    const currentTag = tagSel.value;
    tagSel.innerHTML = '<option value="All">Any tag</option>' + m.tags.map(t => `<option value="${esc(t.name)}">${esc(t.name)} (${t.count})</option>`).join('');
    tagSel.value = m.tags.some(t => t.name === currentTag) ? currentTag : 'All';
    if ($('eduFilter').options.length === 1) {
      $('eduFilter').insertAdjacentHTML('beforeend', m.education_levels.map(l => `<option value="${esc(l)}">${esc(l)} or higher</option>`).join(''));
    }
  }

  async function loadCandidates() {
    const container = $('candidatesContainer');
    const res = await CandidateAPI.search(state.filters);
    if (!res.success) {
      container.innerHTML = `<div class="empty-state"><div class="empty-title">Search failed</div><div class="empty-text">${esc(res.message)}</div></div>`;
      return;
    }
    $('resultsCount').textContent = `${res.total} candidate${res.total === 1 ? '' : 's'}${res.sort === 'relevance' ? ' · best match first' : ''}`;
    $('pageInfo').textContent = `Page ${res.page} of ${res.pages}`;
    $('btnPrev').disabled = res.page <= 1;
    $('btnNext').disabled = res.page >= res.pages;

    if (!res.data.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🔎</div>
          <div class="empty-title">No candidates match these filters</div>
          <div class="empty-text">Remove a filter, or add resumes in the Resume Parser.</div>
        </div>`;
      return;
    }
    container.innerHTML = res.data.map(renderRow).join('');
    container.querySelectorAll('[data-open]').forEach(el => el.addEventListener('click', () => openProfile(el.dataset.open)));
  }

  /* ---------------- List ---------------- */

  function initials(name) {
    return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');
  }

  function stageClass(stage) {
    return `stage-${String(stage).toLowerCase()}`;
  }

  function renderRow(c) {
    const wanted = new Set(state.filters.skills.map(s => s.toLowerCase()));
    const edu = c.highest_education;
    return `
      <article class="candidate-row" data-open="${esc(c.id)}" tabindex="0" role="button" aria-label="Open profile of ${esc(c.full_name || c.id)}">
        <div class="candidate-main">
          <div class="profile-avatar small">${esc(initials(c.full_name))}</div>
          <div class="candidate-text">
            <div class="candidate-name">${esc(c.full_name || 'Unnamed candidate')} <span class="candidate-id">${esc(c.id)}</span></div>
            <div class="candidate-headline">${esc(c.headline || 'No current role found')}</div>
            <div class="candidate-meta">
              ${c.location ? `<span>📍 ${esc(c.location)}</span>` : ''}
              <span>💼 ${c.total_experience_years} yrs</span>
              ${edu ? `<span>🎓 ${esc(edu.degree || edu.level)}</span>` : ''}
              <span>📄 ${c.resumes_count} resume${c.resumes_count === 1 ? '' : 's'}</span>
            </div>
          </div>
        </div>
        <div class="candidate-skills">
          ${c.top_skills.map(s => `<span class="skill-tag ${wanted.has(s.toLowerCase()) ? 'skill-hit' : 'parsed-skill'}">${esc(s)}</span>`).join('')}
          ${c.skills_count > c.top_skills.length ? `<span class="muted">+${c.skills_count - c.top_skills.length}</span>` : ''}
          ${c.tags.map(t => `<span class="tag-chip">🏷️ ${esc(t)}</span>`).join('')}
        </div>
        <div class="candidate-apps">
          ${c.applications.length
            ? c.applications.map(a => `<div class="app-line"><span class="stage-pill ${stageClass(a.stage)}">${esc(a.stage)}</span><span class="app-job">${esc(a.job_title)}</span></div>`).join('')
            : '<span class="muted">No applications · talent pool</span>'}
          <div class="activity">Last activity ${esc(relDate(c.last_activity_at))}</div>
        </div>
      </article>`;
  }

  /* ---------------- Profile ---------------- */

  async function openProfile(id, tab = 'overview') {
    const res = await CandidateAPI.getProfile(id);
    if (!res.success) return toast(res.message || 'Candidate not found', 'error');
    state.profile = res.data;
    state.tab = tab;
    state.timelineType = 'All';
    state.pendingMerge = null;
    state.duplicates = [];
    if (location.hash !== `#${id}`) history.replaceState(null, '', `#${id}`);
    renderProfile();
    modal.classList.add('active');
    const dup = await CandidateAPI.getDuplicates(id);
    state.duplicates = dup.success ? dup.data : [];
    if (state.tab === 'overview' && state.duplicates.length) renderProfile();
  }

  async function reloadProfile(tab) {
    const res = await CandidateAPI.getProfile(state.profile.id);
    if (res.success) state.profile = res.data;
    if (tab) state.tab = tab;
    const dup = await CandidateAPI.getDuplicates(state.profile.id);
    state.duplicates = dup.success ? dup.data : [];
    renderProfile();
    loadCandidates();
    loadMetrics();
  }

  function renderProfile() {
    const p = state.profile;
    $('profileAvatar').textContent = initials(p.full_name);
    $('profileName').textContent = p.full_name || 'Unnamed candidate';
    $('profileHeadline').textContent = `${p.id}${p.headline ? ` · ${p.headline}` : ''}`;
    document.querySelectorAll('.detail-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === state.tab));
    const renderers = { overview: renderOverview, applications: renderApplications, resumes: renderResumes, timeline: renderTimeline, edit: renderEdit };
    body.innerHTML = renderers[state.tab](p);
    bindTab();
  }

  function renderOverview(p) {
    const link = url => url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^https?:\/\//, ''))}</a>` : '<span class="muted">—</span>';
    const byCat = {};
    for (const s of p.skills || []) (byCat[s.category] = byCat[s.category] || []).push(s.name);
    const dup = state.duplicates || [];
    return `
      ${dup.length ? `
        <div class="duplicate-box">
          <strong>Possible duplicate profile${dup.length > 1 ? 's' : ''}</strong>
          ${dup.map(d => `
            <div class="duplicate-row">
              <span>${esc(d.full_name)} · ${esc(d.id)}${d.email ? ` · ${esc(d.email)}` : ''} <span class="muted">(${esc(d.reasons.join(', '))})</span></span>
              ${state.pendingMerge === d.id
                ? `<span class="merge-confirm">Move ${esc(d.id)}'s resumes, applications and history into this profile and delete ${esc(d.id)}?
                     <button class="btn-card btn-card-danger" data-merge-confirm="${esc(d.id)}">Yes, merge</button>
                     <button class="btn-card" data-merge-cancel>Cancel</button></span>`
                : `<span class="duplicate-actions">
                     <button class="btn-card" data-open-other="${esc(d.id)}">View</button>
                     <button class="btn-card btn-card-primary" data-merge="${esc(d.id)}">Merge into this profile</button>
                   </span>`}
            </div>`).join('')}
        </div>` : ''}

      <div class="stat-row">
        <div><span class="stat-value">${p.stats.applications}</span><span class="stat-label">Applications</span></div>
        <div><span class="stat-value">${p.stats.open_applications}</span><span class="stat-label">Open</span></div>
        <div><span class="stat-value">${p.stats.resumes}</span><span class="stat-label">Resumes</span></div>
        <div><span class="stat-value">${p.total_experience_years}</span><span class="stat-label">Years exp.</span></div>
        <div><span class="stat-value small">${esc(fmtDate(p.stats.first_seen))}</span><span class="stat-label">First seen</span></div>
      </div>

      <div class="detail-section">
        <div class="detail-heading">Contact</div>
        <div class="kv-grid">
          <span>Email</span><span>${esc(p.email || '—')}</span>
          <span>Phone</span><span>${esc(p.phone || '—')}</span>
          <span>Location</span><span>${esc(p.location || '—')}</span>
          <span>LinkedIn</span><span>${link(p.linkedin)}</span>
          <span>GitHub</span><span>${link(p.github)}</span>
          <span>Portfolio</span><span>${link(p.portfolio)}</span>
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-heading">Tags</div>
        <div class="skills-tags-wrap">
          ${(p.tags || []).length ? p.tags.map(t => `<span class="tag-chip">🏷️ ${esc(t)}</span>`).join('') : '<span class="muted">No tags yet. Add them in Edit.</span>'}
        </div>
      </div>

      ${p.summary ? `<div class="detail-section"><div class="detail-heading">Summary</div><p class="detail-text">${esc(p.summary)}</p></div>` : ''}

      <div class="detail-section">
        <div class="detail-heading">Skills (${(p.skills || []).length}) · from latest resume</div>
        ${Object.entries(byCat).map(([cat, names]) => `
          <div class="skill-cat">
            <span class="skill-cat-name">${esc(cat)}</span>
            <div class="skills-tags-wrap">${names.map(n => `<span class="skill-tag parsed-skill">${esc(n)}</span>`).join('')}</div>
          </div>`).join('') || '<span class="muted">No skills recorded</span>'}
      </div>

      <div class="detail-section">
        <div class="detail-heading">Experience · ${p.total_experience_years} years</div>
        ${(p.experience || []).map(e => `
          <div class="timeline-item">
            <div class="timeline-title">${esc(e.title || 'Role')} ${e.company ? `<span class="muted">at</span> ${esc(e.company)}` : ''}</div>
            <div class="timeline-meta">${esc(e.start_date || '?')} – ${esc(e.end_date || '?')}</div>
          </div>`).join('') || '<span class="muted">No experience recorded</span>'}
      </div>

      <div class="detail-section">
        <div class="detail-heading">Education</div>
        ${(p.education || []).map(e => `
          <div class="timeline-item">
            <div class="timeline-title">${esc(e.degree || 'Degree')}${e.field ? ` in ${esc(e.field)}` : ''}</div>
            <div class="timeline-meta">${esc(e.institution || '')}${e.end_year ? ` · ${e.end_year}` : ''}${e.grade ? ` · CGPA ${e.grade.value}/${e.grade.scale}` : ''}</div>
          </div>`).join('') || '<span class="muted">No education recorded</span>'}
      </div>`;
  }

  function renderApplications(p) {
    const applied = new Set(p.applications.map(a => a.job_posting_id));
    const available = state.jobs.filter(j => !applied.has(j.id) && j.status !== 'Closed');
    return `
      <div class="add-app">
        <select id="newAppJob" class="form-select" aria-label="Job posting to add">
          <option value="">Add this candidate to a job…</option>
          ${available.map(j => `<option value="${esc(j.id)}">${esc(j.id)} — ${esc(j.title)}${j.status !== 'Published' ? ` (${esc(j.status)})` : ''}</option>`).join('')}
        </select>
        <button type="button" id="btnAddApp" class="btn-primary">➕ Add application</button>
      </div>
      ${p.applications.length ? p.applications.map(a => `
        <div class="app-card">
          <div class="app-card-top">
            <div>
              <div class="timeline-title">${esc(a.job ? a.job.title : a.job_posting_id)}</div>
              <div class="timeline-meta">${esc(a.id)} · ${esc(a.job ? a.job.department : '')} · applied ${esc(fmtDate(a.applied_at))} · source: ${esc(a.source)}</div>
            </div>
            <span class="stage-pill ${stageClass(a.stage)}">${esc(a.stage)}</span>
          </div>
          <ol class="stage-track">
            ${a.stage_history.map(h => `<li><span class="stage-pill ${stageClass(h.stage)}">${esc(h.stage)}</span> <span class="muted">${esc(fmtDate(h.at))} · ${esc(h.by)}</span>${h.reason ? `<div class="stage-reason">“${esc(h.reason)}”</div>` : ''}</li>`).join('')}
          </ol>
          <div class="stage-change">
            <select class="form-select" data-stage-select="${esc(a.id)}" aria-label="New stage for ${esc(a.id)}">
              ${STAGES.map(s => `<option ${s === a.stage ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <input class="form-input" data-stage-reason="${esc(a.id)}" placeholder="Reason (optional)">
            <button type="button" class="btn-card btn-card-primary" data-stage-save="${esc(a.id)}">Update stage</button>
          </div>
        </div>`).join('') : '<div class="empty-inline">No applications yet. This candidate is in the talent pool.</div>'}`;
  }

  function renderResumes(p) {
    if (!p.resumes.length) return '<div class="empty-inline">No resumes are linked to this profile anymore. The history is kept.</div>';
    return p.resumes.map(r => `
      <div class="resume-line">
        <div>
          <div class="timeline-title">${esc(r.original_filename)} ${r.is_latest ? '<span class="latest-badge">Latest · used for profile</span>' : ''}</div>
          <div class="timeline-meta">${esc(r.id)} · ${esc(r.file_type.toUpperCase())} · ${esc(fmtDate(r.created_at))} · ${esc(r.status)} · ${Math.round(r.confidence * 100)}% confidence${r.job_posting_id ? ` · for ${esc(r.job_posting_id)}` : ''}</div>
        </div>
        <a class="btn-card" href="/resumes.html#${encodeURIComponent(r.id)}">Open in parser →</a>
      </div>`).join('');
  }

  function renderTimeline(p) {
    const types = [...new Set(p.timeline.map(e => e.type))];
    const events = state.timelineType === 'All' ? p.timeline : p.timeline.filter(e => e.type === state.timelineType);
    return `
      <div class="timeline-filter">
        <label class="form-label" for="timelineType">Show</label>
        <select id="timelineType" class="form-select">
          <option value="All">All activity (${p.timeline.length})</option>
          ${types.map(t => `<option value="${t}" ${t === state.timelineType ? 'selected' : ''}>${esc((EVENT_LABELS[t] || ['', t])[1])}</option>`).join('')}
        </select>
      </div>
      <ol class="history">
        ${events.map(e => {
          const [icon] = EVENT_LABELS[e.type] || ['•'];
          return `
            <li class="history-item">
              <span class="history-icon" aria-hidden="true">${icon}</span>
              <div class="history-body">
                <div class="history-title">${esc(e.title)}</div>
                ${e.details ? `<div class="history-details">${esc(e.details)}</div>` : ''}
                <div class="history-meta">${esc(fmtDateTime(e.at))} · ${esc(e.actor ? e.actor.name : 'System')}</div>
              </div>
            </li>`;
        }).join('')}
      </ol>`;
  }

  function renderEdit(p) {
    state.editTags = [...(p.tags || [])];
    const locked = new Set(p.locked_fields || []);
    return `
      <p class="form-help edit-intro">Edited fields are kept even when a new resume arrives. Fields marked 🔒 were edited by hand.</p>
      <form id="editForm" class="form-grid">
        ${EDIT_FIELDS.map(([key, label]) => `
          <div class="form-group">
            <label class="form-label" for="edit_${key}">${label} ${locked.has(key) ? '🔒' : ''}</label>
            <input id="edit_${key}" class="form-input" value="${esc(p[key] || '')}" ${key === 'email' ? 'type="email"' : ''}>
          </div>`).join('')}
        <div class="form-group form-full">
          <label class="form-label" for="edit_summary">Summary ${locked.has('summary') ? '🔒' : ''}</label>
          <textarea id="edit_summary" class="form-textarea">${esc(p.summary || '')}</textarea>
        </div>
        <div class="form-group form-full">
          <label class="form-label" for="tagInput">Tags</label>
          <div id="editTags" class="skills-tags-wrap edit-skill-tags"></div>
          <div class="skill-add-row">
            <input id="tagInput" class="form-input" placeholder="e.g. Referral, Remote, Strong portfolio — press Enter">
            <button type="button" id="btnAddTag" class="btn-add-skill">➕ Add</button>
          </div>
        </div>
        <div class="form-group form-full edit-actions">
          ${locked.size ? `<button type="button" id="btnUnlock" class="btn-secondary">Restore 🔒 fields from latest resume</button>` : '<span></span>'}
          <button type="submit" class="btn-primary">💾 Save profile</button>
        </div>
      </form>`;
  }

  function renderEditTags() {
    const wrap = $('editTags');
    wrap.innerHTML = state.editTags.length
      ? state.editTags.map((t, i) => `<span class="tag-chip removable">🏷️ ${esc(t)} <button type="button" data-remove-tag="${i}" aria-label="Remove ${esc(t)}">×</button></span>`).join('')
      : '<span class="muted">No tags</span>';
  }

  function bindTab() {
    if (state.tab === 'edit') {
      renderEditTags();
      const addTag = () => {
        const v = $('tagInput').value.trim();
        if (v && !state.editTags.some(t => t.toLowerCase() === v.toLowerCase())) state.editTags.push(v);
        $('tagInput').value = '';
        renderEditTags();
      };
      $('btnAddTag').addEventListener('click', addTag);
      $('tagInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } });
      $('editForm').addEventListener('submit', async e => {
        e.preventDefault();
        const data = { tags: state.editTags, summary: $('edit_summary').value };
        for (const [key] of EDIT_FIELDS) data[key] = $(`edit_${key}`).value;
        const res = await CandidateAPI.updateProfile(state.profile.id, data);
        if (!res.success) return toast(res.message, 'error');
        toast('Profile saved', 'success');
        state.profile = res.data;
        state.tab = 'overview';
        renderProfile();
        loadCandidates();
        loadMetrics();
      });
      const unlock = $('btnUnlock');
      if (unlock) unlock.addEventListener('click', async () => {
        const res = await CandidateAPI.unlockFields(state.profile.id, state.profile.locked_fields);
        if (!res.success) return toast(res.message, 'error');
        toast('Fields restored from the latest resume', 'success');
        state.profile = res.data;
        renderProfile();
        loadCandidates();
      });
    }
    if (state.tab === 'timeline') {
      $('timelineType').addEventListener('change', e => { state.timelineType = e.target.value; renderProfile(); });
    }
    if (state.tab === 'applications') {
      $('btnAddApp').addEventListener('click', async () => {
        const job = $('newAppJob').value;
        if (!job) return toast('Choose a job posting first', 'warning');
        const res = await CandidateAPI.addApplication(state.profile.id, job);
        if (!res.success) return toast(res.message, 'error');
        toast(`Added to ${res.data.job ? res.data.job.title : job}`, 'success');
        reloadProfile('applications');
      });
    }
  }

  function setupModal() {
    const close = () => {
      modal.classList.remove('active');
      history.replaceState(null, '', location.pathname);
    };
    $('btnCloseProfile').addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('active')) close(); });
    document.querySelectorAll('.detail-tab').forEach(t => t.addEventListener('click', () => { state.tab = t.dataset.tab; renderProfile(); }));

    // Delegated handlers for buttons inside the profile body
    body.addEventListener('click', async e => {
      const t = e.target.closest('button, [data-remove-tag]');
      if (!t) return;
      if (t.dataset.removeTag !== undefined) {
        state.editTags.splice(+t.dataset.removeTag, 1);
        renderEditTags();
      } else if (t.dataset.merge) {
        state.pendingMerge = t.dataset.merge;
        renderProfile();
      } else if (t.dataset.mergeCancel !== undefined) {
        state.pendingMerge = null;
        renderProfile();
      } else if (t.dataset.mergeConfirm) {
        const res = await CandidateAPI.merge(state.profile.id, t.dataset.mergeConfirm);
        if (!res.success) return toast(res.message, 'error');
        toast(res.message, 'success');
        state.pendingMerge = null;
        reloadProfile('overview');
      } else if (t.dataset.openOther) {
        openProfile(t.dataset.openOther);
      } else if (t.dataset.stageSave) {
        const id = t.dataset.stageSave;
        const stage = body.querySelector(`[data-stage-select="${id}"]`).value;
        const reason = body.querySelector(`[data-stage-reason="${id}"]`).value.trim();
        const current = state.profile.applications.find(a => a.id === id);
        if (current && current.stage === stage) return toast(`Already in ${stage}`, 'warning');
        const res = await CandidateAPI.updateStage(id, stage, reason || null);
        if (!res.success) return toast(res.message, 'error');
        toast(`Moved to ${stage}`, 'success');
        reloadProfile('applications');
      }
    });
  }

  function openFromHash() {
    const id = decodeURIComponent(location.hash.replace('#', ''));
    if (/^CAN-\d+$/.test(id) && (!state.profile || state.profile.id !== id || !modal.classList.contains('active'))) {
      openProfile(id);
    }
  }

  /* ---------------- Filters ---------------- */

  function setupFilters() {
    let timer;
    const debounced = fn => { clearTimeout(timer); timer = setTimeout(fn, 250); };
    const apply = () => { state.filters.page = 1; loadCandidates(); };

    $('searchInput').addEventListener('input', e => { state.filters.search = e.target.value; debounced(apply); });
    $('locationFilter').addEventListener('input', e => { state.filters.location = e.target.value; debounced(apply); });
    $('minExp').addEventListener('input', e => { state.filters.min_experience = e.target.value; debounced(apply); });
    $('maxExp').addEventListener('input', e => { state.filters.max_experience = e.target.value; debounced(apply); });
    $('sortSelect').addEventListener('change', e => { state.filters.sort = e.target.value; apply(); });
    $('eduFilter').addEventListener('change', e => { state.filters.education_level = e.target.value; apply(); });
    $('stageFilter').addEventListener('change', e => { state.filters.stage = e.target.value; apply(); });
    $('jobFilter').addEventListener('change', e => { state.filters.job_posting_id = e.target.value; apply(); });
    $('tagFilter').addEventListener('change', e => { state.filters.tag = e.target.value; apply(); });

    const skillInput = $('skillInput');
    const addSkill = () => {
      const v = skillInput.value.trim();
      if (v && !state.filters.skills.some(s => s.toLowerCase() === v.toLowerCase())) state.filters.skills.push(v);
      skillInput.value = '';
      renderSkillChips();
      apply();
    };
    skillInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addSkill(); } });
    skillInput.addEventListener('change', () => { if (skillInput.value.trim()) addSkill(); });
    $('skillChips').addEventListener('click', e => {
      const b = e.target.closest('[data-remove-skill]');
      if (!b) return;
      state.filters.skills.splice(+b.dataset.removeSkill, 1);
      renderSkillChips();
      apply();
    });

    $('btnPrev').addEventListener('click', () => { state.filters.page--; loadCandidates(); });
    $('btnNext').addEventListener('click', () => { state.filters.page++; loadCandidates(); });
    $('btnReset').addEventListener('click', () => {
      Object.assign(state.filters, { search: '', skills: [], min_experience: '', max_experience: '', education_level: '', stage: 'All', job_posting_id: 'All', tag: 'All', location: '', sort: '', page: 1 });
      ['searchInput', 'locationFilter', 'minExp', 'maxExp'].forEach(id => { $(id).value = ''; });
      $('sortSelect').value = '';
      $('eduFilter').value = '';
      ['stageFilter', 'jobFilter', 'tagFilter'].forEach(id => { $(id).value = 'All'; });
      renderSkillChips();
      loadCandidates();
    });

    // Keyboard access for rows
    $('candidatesContainer').addEventListener('keydown', e => {
      const row = e.target.closest('[data-open]');
      if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openProfile(row.dataset.open); }
    });
  }

  function renderSkillChips() {
    $('skillChips').innerHTML = state.filters.skills.map((s, i) =>
      `<span class="skill-tag skill-hit removable">${esc(s)} <button type="button" data-remove-skill="${i}" aria-label="Remove ${esc(s)}">×</button></span>`).join('');
  }

  /* ---------------- Utils ---------------- */

  function fmtDate(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function fmtDateTime(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function relDate(iso) {
    if (!iso) return '—';
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 30) return `${days} days ago`;
    return `on ${fmtDate(iso)}`;
  }

  function esc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(message, type = 'info') {
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<span>${icons[type] || 'ℹ️'}</span> <span>${esc(message)}</span>`;
    $('toastContainer').appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s ease';
      setTimeout(() => el.remove(), 300);
    }, 3500);
  }
});
