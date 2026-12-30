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
    note_added: ['💬', 'Note'],
    talent_pool_added: ['🌱', 'Added to talent pool'],
    talent_pool_removed: ['🚫', 'Removed from talent pool'],
    talent_pool_invited: ['🔁', 'Re-matched from talent pool']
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
    pendingMerge: null,
    // F16: internal notes
    notes: null,
    notesCounts: null,
    notesFilter: 'all',
    replyTo: null,
    editingNote: null,
    confirmDelete: null,
    noteCountByCandidate: {}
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

    // F16: switching team member changes which notes are visible
    if (window.HireIQTeam) {
      window.HireIQTeam.onChange(() => {
        loadCandidates();
        if (modal.classList.contains('active')) {
          resetNoteState();
          renderProfile();
        }
      });
    }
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
    const [res, counts] = await Promise.all([CandidateAPI.search(state.filters), NoteAPI.counts()]);
    state.noteCountByCandidate = counts.success ? counts.data : {};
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
              ${state.noteCountByCandidate[c.id] ? `<span>💬 ${state.noteCountByCandidate[c.id]} note${state.noteCountByCandidate[c.id] === 1 ? '' : 's'}</span>` : ''}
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
    resetNoteState();
    const hash = tab === 'overview' ? id : `${id}-${tab}`;
    if (location.hash !== `#${hash}`) history.replaceState(null, '', `#${hash}`);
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
    // F15: show talent pool membership next to the headline
    if (p.talent_pool && p.talent_pool.status !== 'Removed') {
      const chip = document.createElement('a');
      chip.href = '/talent-pool.html';
      chip.className = 'chip chip-pool';
      chip.style.marginLeft = '0.5rem';
      chip.style.textDecoration = 'none';
      chip.textContent = p.talent_pool.status === 'Active' ? '🌱 In talent pool' : '🔁 Re-engaged from talent pool';
      $('profileHeadline').appendChild(chip);
    }
    document.querySelectorAll('.detail-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === state.tab));
    const count = state.noteCountByCandidate[p.id];
    $('notesTabCount').hidden = !count;
    $('notesTabCount').textContent = count || '';
    const renderers = { overview: renderOverview, applications: renderApplications, resumes: renderResumes, timeline: renderTimeline, edit: renderEdit, notes: renderNotes };
    body.innerHTML = renderers[state.tab](p);
    bindTab();
    if (state.tab === 'notes' && !state.notes) loadNotes();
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
    if (state.tab === 'notes') bindNotes();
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

  /* ---------------- F16: Team notes ---------------- */

  function resetNoteState() {
    state.notes = null;
    state.notesCounts = null;
    state.notesFilter = 'all';
    state.replyTo = null;
    state.editingNote = null;
    state.confirmDelete = null;
  }

  async function loadNotes() {
    const res = await NoteAPI.list(state.profile.id, state.notesFilter);
    if (!res.success) {
      state.notes = [];
      if (state.tab === 'notes') body.querySelector('#notesList').innerHTML = `<div class="empty-inline">${esc(res.message)}</div>`;
      return;
    }
    state.notes = res.data;
    state.notesCounts = res.counts;
    if (state.notesFilter === 'all') state.noteCountByCandidate[state.profile.id] = res.counts.total;
    if (state.tab === 'notes') renderProfile();
  }

  function renderNotes(p) {
    const team = window.HireIQTeam;
    const me = team ? team.current() : null;
    const appLabel = id => {
      const a = p.applications.find(x => x.id === id);
      return a ? (a.job ? a.job.title : a.job_posting_id) : id;
    };
    const counts = state.notesCounts;
    const filters = [['all', 'All notes'], ['general', 'General'], ...p.applications.map(a => [a.id, appLabel(a.id)])];

    return `
      <form id="noteForm" class="note-composer" data-composer="new">
        <div class="composer-who">
          <span class="note-avatar">${esc(me ? me.initials : '?')}</span>
          <span class="muted">Writing as <strong>${esc(me ? me.name : 'nobody')}</strong></span>
        </div>
        <div class="composer-field">
          <label class="sr-only" for="noteBody">Note</label>
          <textarea id="noteBody" class="form-textarea note-input" maxlength="2000" placeholder="Share feedback with the hiring team. Type @ to mention someone."></textarea>
        </div>
        <div class="composer-row">
          <select id="noteApp" class="form-select" aria-label="About which application">
            <option value="">General note</option>
            ${p.applications.map(a => `<option value="${esc(a.id)}">About: ${esc(appLabel(a.id))}</option>`).join('')}
          </select>
          <div class="visibility" role="radiogroup" aria-label="Who can see this note">
            <label><input type="radio" name="noteVisibility" value="team" checked> 👥 Hiring team</label>
            <label><input type="radio" name="noteVisibility" value="private"> 🔒 Only me</label>
          </div>
          <span id="noteCounter" class="note-counter">0 / 2000</span>
          <button type="submit" class="btn-primary">Post note</button>
        </div>
        <p class="form-help">Internal only. Candidates never see notes. Private notes are visible only to you and can't mention anyone.</p>
      </form>

      <div class="notes-filter" role="tablist" aria-label="Filter notes">
        ${filters.map(([id, label]) => `<button type="button" class="filter-chip ${state.notesFilter === id ? 'active' : ''}" data-note-filter="${esc(id)}">${esc(label)}</button>`).join('')}
        ${counts ? `<span class="muted notes-summary">${counts.team} team · ${counts.private} private${counts.pinned ? ` · ${counts.pinned} pinned` : ''}</span>` : ''}
      </div>

      <div id="notesList">
        ${state.notes === null
          ? '<div class="empty-inline">Loading notes…</div>'
          : state.notes.length
            ? state.notes.map(n => renderNote(n, appLabel)).join('')
            : '<div class="empty-inline">No notes yet. Start the conversation about this candidate.</div>'}
      </div>`;
  }

  function renderNote(n, appLabel, isReply = false) {
    const team = window.HireIQTeam;
    const author = n.author || { name: 'Former member', initials: '?', role: '' };
    if (n.deleted) {
      return `
        <article class="note-card deleted">
          <div class="note-body muted">This note was deleted by ${esc(author.name)}.</div>
          ${n.replies && n.replies.length ? `<div class="note-replies">${n.replies.map(r => renderNote(r, appLabel, true)).join('')}</div>` : ''}
        </article>`;
    }
    const editing = state.editingNote === n.id;
    return `
      <article class="note-card ${n.pinned ? 'pinned' : ''} ${n.visibility === 'private' ? 'private' : ''} ${isReply ? 'reply' : ''}" id="note-${esc(n.id)}">
        <header class="note-head">
          <span class="note-avatar">${esc(author.initials)}</span>
          <div class="note-author">
            <strong>${esc(author.name)}</strong> <span class="muted">${esc(author.role)}</span>
            <div class="note-meta">${esc(fmtDateTime(n.created_at))}${n.edited ? ' · edited' : ''}</div>
          </div>
          <div class="note-badges">
            ${n.pinned ? '<span class="note-badge pin">📌 Pinned</span>' : ''}
            ${n.visibility === 'private' ? '<span class="note-badge priv">🔒 Only you</span>' : ''}
            ${!isReply && n.application_id ? `<span class="note-badge app">${esc(appLabel(n.application_id))}</span>` : ''}
          </div>
        </header>
        ${editing
          ? `<form class="note-edit" data-edit-form="${esc(n.id)}">
               <div class="composer-field"><textarea class="form-textarea note-input" maxlength="2000" data-edit-body>${esc(n.body)}</textarea></div>
               <div class="note-actions"><button type="submit" class="btn-card btn-card-primary">Save</button><button type="button" class="btn-card" data-note-cancel>Cancel</button></div>
             </form>`
          : `<div class="note-body">${team ? team.formatBody(n.body) : esc(n.body)}</div>`}
        ${!editing ? `
          <div class="note-actions">
            ${!isReply && n.visibility === 'team' ? `<button type="button" class="link-btn" data-note-reply="${esc(n.id)}">↩ Reply${n.replies && n.replies.length ? ` (${n.replies.length})` : ''}</button>` : ''}
            ${n.can_pin ? `<button type="button" class="link-btn" data-note-pin="${esc(n.id)}" data-pinned="${n.pinned}">${n.pinned ? 'Unpin' : '📌 Pin'}</button>` : ''}
            ${n.can_edit ? `<button type="button" class="link-btn" data-note-edit="${esc(n.id)}">Edit</button>` : ''}
            ${n.can_edit ? (state.confirmDelete === n.id
              ? `<span class="confirm-inline">Delete this note? <button type="button" class="btn-card btn-card-danger" data-note-delete-confirm="${esc(n.id)}">Delete</button><button type="button" class="btn-card" data-note-cancel>Keep</button></span>`
              : `<button type="button" class="link-btn danger" data-note-delete="${esc(n.id)}">Delete</button>`) : ''}
          </div>` : ''}
        ${n.replies && n.replies.length ? `<div class="note-replies">${n.replies.map(r => renderNote(r, appLabel, true)).join('')}</div>` : ''}
        ${state.replyTo === n.id ? `
          <form class="note-reply-form" data-reply-form="${esc(n.id)}">
            <div class="composer-field"><textarea class="form-textarea note-input" maxlength="2000" placeholder="Write a reply. Type @ to mention someone." data-reply-body></textarea></div>
            <div class="note-actions"><button type="submit" class="btn-card btn-card-primary">Reply</button><button type="button" class="btn-card" data-note-cancel>Cancel</button></div>
          </form>` : ''}
      </article>`;
  }

  function bindNotes() {
    const team = window.HireIQTeam;
    body.querySelectorAll('.note-input').forEach(t => { if (team) team.attachMentions(t); });
    const input = $('noteBody');
    if (input) {
      input.addEventListener('input', () => { $('noteCounter').textContent = `${input.value.length} / 2000`; });
    }
    const focusTarget = body.querySelector('[data-reply-body], [data-edit-body]');
    if (focusTarget) focusTarget.focus();
  }

  function warnUnknownMentions(res) {
    if (res.unknown_mentions && res.unknown_mentions.length) {
      toast(`No team member called @${res.unknown_mentions.join(', @')}. Nobody was notified for that name.`, 'warning');
    }
  }

  async function handleNoteSubmit(form) {
    const profileId = state.profile.id;
    if (form.dataset.composer === 'new') {
      const text = $('noteBody').value.trim();
      if (!text) return toast('Write something before posting', 'warning');
      const visibility = form.querySelector('input[name="noteVisibility"]:checked').value;
      const res = await NoteAPI.create(profileId, { body: text, visibility, application_id: $('noteApp').value || null });
      if (!res.success) return toast(res.message, 'error');
      toast(res.message, 'success');
      warnUnknownMentions(res);
    } else if (form.dataset.replyForm) {
      const text = form.querySelector('[data-reply-body]').value.trim();
      if (!text) return toast('Write a reply first', 'warning');
      const res = await NoteAPI.create(profileId, { body: text, parent_id: form.dataset.replyForm });
      if (!res.success) return toast(res.message, 'error');
      toast('Reply posted', 'success');
      warnUnknownMentions(res);
      state.replyTo = null;
    } else if (form.dataset.editForm) {
      const text = form.querySelector('[data-edit-body]').value.trim();
      const res = await NoteAPI.update(form.dataset.editForm, text);
      if (!res.success) return toast(res.message, 'error');
      toast('Note updated', 'success');
      warnUnknownMentions(res);
      state.editingNote = null;
    }
    state.notes = null;
    await loadNotes();
    if (window.HireIQTeam) window.HireIQTeam.refreshBell();
    loadCandidates();
  }

  async function handleNoteClick(t) {
    if (t.dataset.noteFilter) {
      state.notesFilter = t.dataset.noteFilter;
      state.notes = null;
      renderProfile();
      return true;
    }
    if (t.dataset.noteReply) { state.replyTo = t.dataset.noteReply; state.editingNote = null; state.confirmDelete = null; renderProfile(); return true; }
    if (t.dataset.noteEdit) { state.editingNote = t.dataset.noteEdit; state.replyTo = null; state.confirmDelete = null; renderProfile(); return true; }
    if (t.dataset.noteDelete) { state.confirmDelete = t.dataset.noteDelete; renderProfile(); return true; }
    if (t.dataset.noteCancel !== undefined) { state.replyTo = null; state.editingNote = null; state.confirmDelete = null; renderProfile(); return true; }
    if (t.dataset.noteDeleteConfirm) {
      const res = await NoteAPI.remove(t.dataset.noteDeleteConfirm);
      if (!res.success) { toast(res.message, 'error'); return true; }
      toast(res.message, 'success');
      state.confirmDelete = null;
      state.notes = null;
      await loadNotes();
      loadCandidates();
      return true;
    }
    if (t.dataset.notePin) {
      const res = await NoteAPI.pin(t.dataset.notePin, t.dataset.pinned !== 'true');
      if (!res.success) { toast(res.message, 'error'); return true; }
      toast(res.message, 'success');
      state.notes = null;
      await loadNotes();
      return true;
    }
    return false;
  }

  function setupModal() {
    const close = () => {
      modal.classList.remove('active');
      history.replaceState(null, '', location.pathname);
    };
    $('btnCloseProfile').addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('active')) close(); });
    document.querySelectorAll('.detail-tab').forEach(t => t.addEventListener('click', () => {
      state.tab = t.dataset.tab;
      const hash = state.tab === 'overview' ? state.profile.id : `${state.profile.id}-${state.tab}`;
      history.replaceState(null, '', `#${hash}`);
      renderProfile();
    }));
    body.addEventListener('submit', e => {
      const form = e.target.closest('form[data-composer], form[data-reply-form], form[data-edit-form]');
      if (!form) return;
      e.preventDefault();
      handleNoteSubmit(form);
    });

    // Delegated handlers for buttons inside the profile body
    body.addEventListener('click', async e => {
      const t = e.target.closest('button, [data-remove-tag]');
      if (!t) return;
      if (await handleNoteClick(t)) return;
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

  // #CAN-1001 opens a profile; #CAN-1001-notes (etc.) opens it on that tab
  function openFromHash() {
    const m = decodeURIComponent(location.hash.replace('#', '')).match(/^(CAN-\d+)(?:-(applications|resumes|timeline|edit|notes))?$/);
    if (!m) return;
    const [, id, tab = 'overview'] = m;
    if (state.profile && state.profile.id === id && modal.classList.contains('active')) {
      if (state.tab !== tab) { state.tab = tab; renderProfile(); }
      if (tab === 'notes') { state.notes = null; loadNotes(); }
      return;
    }
    openProfile(id, tab);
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
