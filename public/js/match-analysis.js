document.addEventListener('DOMContentLoaded', () => {
  const filters = {
    job_posting_id: 'All',
    min_score: '',
    search: ''
  };

  let cachedJobs = [];
  let cachedCandidates = [];

  const matchesContainer = document.getElementById('matchesContainer');
  const searchInput = document.getElementById('matchSearchInput');
  const jobFilter = document.getElementById('matchJobFilter');
  const scoreFilter = document.getElementById('matchScoreFilter');
  const batchJobSelect = document.getElementById('batchJobSelect');
  const btnRunBatchMatch = document.getElementById('btnRunBatchMatch');

  // Metrics
  const metricEvaluated = document.getElementById('metricEvaluated');
  const metricAvgScore = document.getElementById('metricAvgScore');
  const metricStrong = document.getElementById('metricStrong');
  const metricModerate = document.getElementById('metricModerate');
  const metricTopScore = document.getElementById('metricTopScore');

  // Custom Match Modal
  const customMatchModal = document.getElementById('customMatchModal');
  const customMatchForm = document.getElementById('customMatchForm');
  const btnOpenCustomMatch = document.getElementById('btnOpenCustomMatch');
  const btnCloseCustomModal = document.getElementById('btnCloseCustomModal');
  const btnCancelCustomModal = document.getElementById('btnCancelCustomModal');
  const customJobSelect = document.getElementById('customJobSelect');
  const presetApplicantSelect = document.getElementById('presetApplicantSelect');

  // Details Modal
  const matchDetailsModal = document.getElementById('matchDetailsModal');
  const matchDetailsBody = document.getElementById('matchDetailsBody');
  const btnCloseMatchDetails = document.getElementById('btnCloseMatchDetails');

  init();

  async function init() {
    setupListeners();
    await Promise.all([loadJobs(), loadCandidates()]);
    await refreshAll();
  }

  function setupListeners() {
    let searchTimer;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        filters.search = e.target.value;
        loadMatches();
      }, 220);
    });

    jobFilter.addEventListener('change', (e) => {
      filters.job_posting_id = e.target.value;
      loadMatches();
    });

    scoreFilter.addEventListener('change', (e) => {
      filters.min_score = e.target.value;
      loadMatches();
    });

    btnRunBatchMatch.addEventListener('click', runBatchMatch);

    btnOpenCustomMatch.addEventListener('click', () => {
      customMatchForm.reset();
      document.getElementById('candExp').value = 4;
      openModal(customMatchModal);
    });
    btnCloseCustomModal.addEventListener('click', () => closeModal(customMatchModal));
    btnCancelCustomModal.addEventListener('click', () => closeModal(customMatchModal));
    btnCloseMatchDetails.addEventListener('click', () => closeModal(matchDetailsModal));

    [customMatchModal, matchDetailsModal].forEach(modal => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal(modal);
      });
    });

    presetApplicantSelect.addEventListener('change', onPresetSelect);
    customMatchForm.addEventListener('submit', handleCustomSubmit);
  }

  async function refreshAll() {
    await Promise.all([loadMetrics(), loadMatches()]);
  }

  async function loadJobs() {
    try {
      const res = await API.getPostings({});
      if (!res.success) return;
      cachedJobs = res.data || [];

      jobFilter.innerHTML = '<option value="All">All Job Postings</option>';
      batchJobSelect.innerHTML = '';
      customJobSelect.innerHTML = '';

      cachedJobs.forEach(j => {
        const label = `[${j.id}] ${j.title} (${(j.skills || []).length} weighted skills)`;
        const opt1 = new Option(label, j.id);
        const opt2 = new Option(label, j.id);
        const opt3 = new Option(label, j.id);
        jobFilter.appendChild(opt1);
        batchJobSelect.appendChild(opt2);
        customJobSelect.appendChild(opt3);
      });
    } catch (err) {
      console.error('Error loading job postings:', err);
    }
  }

  async function loadCandidates() {
    try {
      const res = await API.getMatchCandidates('All');
      if (!res.success) return;
      cachedCandidates = res.data || [];
      presetApplicantSelect.innerHTML = '<option value="">-- Enter Custom Candidate Manually --</option>';
      cachedCandidates.forEach(c => {
        const opt = new Option(`[${c.application_id}] ${c.candidate_name} (${c.job_posting_id})`, c.application_id);
        presetApplicantSelect.appendChild(opt);
      });
    } catch (err) {
      console.error('Error loading parsed candidates:', err);
    }
  }

  function onPresetSelect() {
    const appId = presetApplicantSelect.value;
    if (!appId) return;
    const cand = cachedCandidates.find(c => c.application_id === appId);
    if (!cand) return;

    customJobSelect.value = cand.job_posting_id;
    document.getElementById('candName').value = cand.candidate_name;
    document.getElementById('candExp').value = cand.experience_years || 0;
    document.getElementById('candEducation').value = cand.education || '';
    document.getElementById('candSkills').value = (cand.skills || []).join(', ');
    document.getElementById('candResumeText').value = cand.resume_text || '';
    showToast(`Loaded parsed resume for ${cand.candidate_name}`, 'info');
  }

  async function loadMetrics() {
    try {
      const res = await API.getJobMatchMetrics();
      if (res.success) {
        const m = res.data;
        metricEvaluated.textContent = m.total_evaluated;
        metricAvgScore.textContent = m.average_score;
        metricStrong.textContent = m.strong_matches;
        metricModerate.textContent = m.moderate_matches;
        metricTopScore.textContent = m.top_score;
      }
    } catch (err) {
      console.error('Error loading metrics:', err);
    }
  }

  async function loadMatches() {
    try {
      matchesContainer.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:2rem;">Computing and loading AI match scores...</div>';
      const res = await API.getJobMatches(filters);

      if (!res.success || res.data.length === 0) {
        matchesContainer.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">🎯</div>
            <h3 class="empty-title">No Match Results Found</h3>
            <p class="empty-text">Click "⚡ Score All Applicants" or "🧪 Score Custom Resume" to generate TF-IDF &amp; weighted skill gap analysis.</p>
          </div>
        `;
        return;
      }

      matchesContainer.innerHTML = '';
      res.data.forEach(item => {
        matchesContainer.appendChild(renderMatchCard(item));
      });
    } catch (err) {
      console.error('Error loading matches:', err);
      matchesContainer.innerHTML = '<div style="grid-column:1/-1; color:var(--danger); text-align:center;">Failed to load match results.</div>';
    }
  }

  function getScoreClass(score) {
    if (score >= 75) return 'score-high';
    if (score >= 50) return 'score-mid';
    return 'score-low';
  }

  function renderMatchCard(m) {
    const card = document.createElement('div');
    card.className = 'posting-card';

    const scoreClass = getScoreClass(m.score);
    const matchedHtml = (m.matched_skills || []).length > 0
      ? m.matched_skills.map(s => `<span class="skill-tag tag-matched">✅ ${escapeHtml(s.skill_name)} (W:${s.weight})</span>`).join('')
      : '<span style="font-size:0.78rem; color:var(--neutral-500);">No required skills matched</span>';

    const missingHtml = (m.missing_skills || []).length > 0
      ? m.missing_skills.map(s => `<span class="skill-tag tag-missing">❌ ${escapeHtml(s.skill_name)} (W:${s.weight})</span>`).join('')
      : '<span style="font-size:0.78rem; color:#166534; font-weight:600;">All required skills covered!</span>';

    card.innerHTML = `
      <div class="card-top">
        <div>
          <div style="font-size:0.75rem; font-weight:700; color:var(--primary); margin-bottom:0.2rem;">
            ${escapeHtml(m.id)} &bull; ${escapeHtml(m.application_id)}
          </div>
          <h3 class="card-title">${escapeHtml(m.candidate_name)}</h3>
          <div style="font-size:0.82rem; color:var(--neutral-500); margin-top:0.15rem;">
            Applied for: <strong>${escapeHtml(m.job_title)}</strong> (${escapeHtml(m.job_posting_id)})
          </div>
        </div>
        <div class="score-ring ${scoreClass}" title="Overall AI Match Score (0-100)">
          <span class="score-num">${escapeHtml(m.score)}</span>
          <span class="score-sub">/ 100</span>
        </div>
      </div>

      <div class="card-meta-chips">
        <span class="meta-chip">⏳ ${escapeHtml(m.experience_years)} yrs exp</span>
        <span class="meta-chip">🎓 ${escapeHtml(m.education)}</span>
        <span class="engine-pill">⚙️ ${escapeHtml(m.engine || 'python-sklearn')}</span>
      </div>

      <div class="breakdown-grid">
        <div class="bar-row">
          <div class="bar-label"><span>Weighted Skills (50%)</span><span>${m.weighted_skill_score}%</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, m.weighted_skill_score)}%;"></div></div>
        </div>
        <div class="bar-row">
          <div class="bar-label"><span>TF-IDF Cosine (20%)</span><span>${m.tfidf_similarity}%</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, m.tfidf_similarity)}%; background:#8b5cf6;"></div></div>
        </div>
        <div class="bar-row">
          <div class="bar-label"><span>Experience (20%)</span><span>${m.experience_score}%</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, m.experience_score)}%; background:#10b981;"></div></div>
        </div>
        <div class="bar-row">
          <div class="bar-label"><span>Education (10%)</span><span>${m.education_score}%</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, m.education_score)}%; background:#f59e0b;"></div></div>
        </div>
      </div>

      <div class="skills-block">
        <div class="skills-heading">
          <span>Skill Gap Analysis</span>
          <span style="font-size:0.7rem; text-transform:none;">Weight: ${m.matched_weight}/${m.total_weight}</span>
        </div>
        <div style="margin-bottom:0.5rem;">
          <div style="font-size:0.72rem; font-weight:700; color:#166534; margin-bottom:0.25rem;">MATCHED SKILLS</div>
          <div class="skills-tags-wrap">${matchedHtml}</div>
        </div>
        <div>
          <div style="font-size:0.72rem; font-weight:700; color:#991b1b; margin-bottom:0.25rem;">MISSING SKILLS</div>
          <div class="skills-tags-wrap">${missingHtml}</div>
        </div>
      </div>

      <div class="card-actions">
        <button class="btn-card btn-card-primary btn-match-details" data-id="${escapeHtml(m.id)}">🔍 Full Breakdown</button>
        <button class="btn-card btn-re-eval" data-app="${escapeHtml(m.application_id)}" data-job="${escapeHtml(m.job_posting_id)}">🔄 Re-score</button>
        <button class="btn-card btn-card-danger btn-match-del" data-id="${escapeHtml(m.id)}" style="margin-left:auto;">🗑️</button>
      </div>
    `;

    card.querySelector('.btn-match-details').addEventListener('click', () => openDetails(m.id));
    card.querySelector('.btn-re-eval').addEventListener('click', async (e) => {
      const appId = e.currentTarget.dataset.app;
      const jobId = e.currentTarget.dataset.job;
      if (appId.startsWith('CUSTOM-')) {
        showToast('Use Score Custom Resume to re-evaluate custom candidates', 'info');
        return;
      }
      await evaluateApplication(appId, jobId);
    });
    card.querySelector('.btn-match-del').addEventListener('click', () => deleteMatch(m.id));

    return card;
  }

  async function runBatchMatch() {
    const jobId = batchJobSelect.value;
    if (!jobId) return;

    btnRunBatchMatch.disabled = true;
    btnRunBatchMatch.textContent = 'Scoring...';
    try {
      const res = await API.evaluateAllForJob(jobId);
      if (res.success) {
        showToast(res.message, 'success');
        filters.job_posting_id = jobId;
        jobFilter.value = jobId;
        await refreshAll();
      } else {
        showToast(res.message || 'Batch scoring failed', 'error');
      }
    } catch (err) {
      showToast('Error running AI match engine', 'error');
    } finally {
      btnRunBatchMatch.disabled = false;
      btnRunBatchMatch.textContent = '⚡ Score All Applicants';
    }
  }

  async function evaluateApplication(applicationId, jobId) {
    try {
      const res = await API.evaluateMatch({ application_id: applicationId, job_posting_id: jobId });
      if (res.success) {
        showToast(res.message, 'success');
        await refreshAll();
      } else {
        showToast(res.message || 'Evaluation failed', 'error');
      }
    } catch (err) {
      showToast('Error evaluating candidate', 'error');
    }
  }

  async function handleCustomSubmit(e) {
    e.preventDefault();
    const jobId = customJobSelect.value;
    const presetAppId = presetApplicantSelect.value;

    const payload = {
      job_posting_id: jobId,
      custom_resume: {
        application_id: presetAppId || undefined,
        candidate_name: document.getElementById('candName').value.trim(),
        experience_years: parseFloat(document.getElementById('candExp').value) || 0,
        education: document.getElementById('candEducation').value.trim(),
        skills: document.getElementById('candSkills').value.split(',').map(s => s.trim()).filter(Boolean),
        resume_text: document.getElementById('candResumeText').value.trim()
      }
    };

    try {
      const res = await API.evaluateMatch(payload);
      if (res.success) {
        showToast(res.message, 'success');
        closeModal(customMatchModal);
        await refreshAll();
      } else {
        showToast(res.message || 'Scoring failed', 'error');
      }
    } catch (err) {
      showToast('Network error running AI scoring', 'error');
    }
  }

  async function openDetails(id) {
    try {
      const res = await API.getJobMatchById(id);
      if (!res.success) return showToast('Could not load breakdown', 'error');
      const m = res.data;
      const scoreClass = getScoreClass(m.score);

      matchDetailsBody.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:1.1rem;">
          <div>
            <div style="font-size:0.8rem; font-weight:700; color:var(--primary);">${escapeHtml(m.id)} &bull; ${escapeHtml(m.application_id)}</div>
            <h2 style="font-size:1.35rem; font-weight:800; color:var(--neutral-900);">${escapeHtml(m.candidate_name)}</h2>
            <div style="font-size:0.875rem; color:var(--neutral-500);">Matched against: <strong>${escapeHtml(m.job_title)}</strong> (${escapeHtml(m.job_posting_id)})</div>
          </div>
          <div class="score-ring ${scoreClass}">
            <span class="score-num">${m.score}</span>
            <span class="score-sub">/ 100</span>
          </div>
        </div>

        <div style="background:var(--neutral-100); padding:0.9rem 1rem; border-radius:var(--radius-md); margin-bottom:1.1rem; font-size:0.84rem;">
          <div><strong>Weighted Formula:</strong> <code>${escapeHtml(m.formula)}</code></div>
          <div style="margin-top:0.35rem;">
            <strong>Calculation:</strong>
            0.50 &times; ${m.weighted_skill_score} + 0.20 &times; ${m.tfidf_similarity} + 0.20 &times; ${m.experience_score} + 0.10 &times; ${m.education_score}
            = <strong>${m.score} / 100</strong>
          </div>
          <div style="margin-top:0.25rem; color:var(--neutral-600);">Engine: ${escapeHtml(m.engine)}</div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:1rem; margin-bottom:1.1rem;">
          <div style="background:#f0fdf4; border:1px solid #bbf7d0; padding:0.85rem; border-radius:var(--radius-md);">
            <div style="font-size:0.8rem; font-weight:700; color:#166534; margin-bottom:0.45rem;">✅ Matched Skills (${(m.matched_skills || []).length})</div>
            <div class="skills-tags-wrap">
              ${(m.matched_skills || []).map(s => `<span class="skill-tag tag-matched">${escapeHtml(s.skill_name)} (W:${s.weight})</span>`).join('') || 'None'}
            </div>
          </div>
          <div style="background:#fef2f2; border:1px solid #fecaca; padding:0.85rem; border-radius:var(--radius-md);">
            <div style="font-size:0.8rem; font-weight:700; color:#991b1b; margin-bottom:0.45rem;">❌ Missing Skills (${(m.missing_skills || []).length})</div>
            <div class="skills-tags-wrap">
              ${(m.missing_skills || []).map(s => `<span class="skill-tag tag-missing">${escapeHtml(s.skill_name)} (W:${s.weight})</span>`).join('') || 'None'}
            </div>
          </div>
        </div>

        <div>
          <h4 style="font-size:0.9rem; font-weight:700; color:var(--neutral-700); margin-bottom:0.4rem;">Parsed Resume Text (TF-IDF Input)</h4>
          <div style="background:#ffffff; border:1px solid var(--neutral-200); border-radius:var(--radius-md); padding:0.9rem; font-size:0.85rem; line-height:1.5;">
            ${escapeHtml(m.resume_text || 'No resume text stored.')}
          </div>
        </div>
      `;
      openModal(matchDetailsModal);
    } catch (err) {
      showToast('Error opening breakdown', 'error');
    }
  }

  async function deleteMatch(id) {
    if (!confirm(`Remove match evaluation ${id}?`)) return;
    try {
      const res = await API.deleteJobMatch(id);
      if (res.success) {
        showToast(res.message, 'success');
        await refreshAll();
      }
    } catch (err) {
      showToast('Error deleting match', 'error');
    }
  }

  function openModal(m) { m.classList.add('active'); }
  function closeModal(m) { m.classList.remove('active'); }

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
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
});
