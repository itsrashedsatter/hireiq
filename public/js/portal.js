document.addEventListener('DOMContentLoaded', () => {
  const filters = {
    search: '',
    department: 'All',
    location: 'All',
    job_type: 'All'
  };

  let cachedJobs = [];
  let selectedResume = null;
  let filtersPopulated = false;

  // DOM Elements
  const tabBrowse = document.getElementById('tabBrowse');
  const tabTrack = document.getElementById('tabTrack');
  const browseSection = document.getElementById('browseSection');
  const trackSection = document.getElementById('trackSection');

  const metricOpenJobs = document.getElementById('metricOpenJobs');
  const metricDepartments = document.getElementById('metricDepartments');
  const metricLocations = document.getElementById('metricLocations');
  const metricApplications = document.getElementById('metricApplications');

  const portalSearch = document.getElementById('portalSearch');
  const filterDepartment = document.getElementById('filterDepartment');
  const filterLocation = document.getElementById('filterLocation');
  const filterJobType = document.getElementById('filterJobType');
  const btnResetFilters = document.getElementById('btnResetFilters');
  const portalJobsGrid = document.getElementById('portalJobsGrid');

  // Application Modal
  const applyModal = document.getElementById('applyModal');
  const applyModalTitle = document.getElementById('applyModalTitle');
  const applyModalSubtitle = document.getElementById('applyModalSubtitle');
  const btnCloseApplyModal = document.getElementById('btnCloseApplyModal');
  const btnCancelApply = document.getElementById('btnCancelApply');
  const applicationForm = document.getElementById('applicationForm');
  const applyFormAlert = document.getElementById('applyFormAlert');
  const candResumeFile = document.getElementById('candResumeFile');
  const resumeMetaPreview = document.getElementById('resumeMetaPreview');

  // Tracking Form
  const trackForm = document.getElementById('trackForm');
  const trackAppId = document.getElementById('trackAppId');
  const trackEmail = document.getElementById('trackEmail');
  const trackPhone = document.getElementById('trackPhone');
  const trackResults = document.getElementById('trackResults');

  init();

  async function init() {
    bindEvents();
    await Promise.all([loadMetrics(), loadOpenJobs()]);

    // Support direct ?apply=JOB-1001 deep link
    const params = new URLSearchParams(window.location.search);
    const applyJobId = params.get('apply');
    if (applyJobId) {
      const targetJob = cachedJobs.find(j => j.id === applyJobId);
      if (targetJob) openApplyModal(targetJob);
    }
  }

  function bindEvents() {
    tabBrowse.addEventListener('click', () => switchTab('browse'));
    tabTrack.addEventListener('click', () => switchTab('track'));

    let searchTimer;
    portalSearch.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        filters.search = e.target.value;
        loadOpenJobs();
      }, 220);
    });

    filterDepartment.addEventListener('change', (e) => {
      filters.department = e.target.value;
      loadOpenJobs();
    });

    filterLocation.addEventListener('change', (e) => {
      filters.location = e.target.value;
      loadOpenJobs();
    });

    filterJobType.addEventListener('change', (e) => {
      filters.job_type = e.target.value;
      loadOpenJobs();
    });

    btnResetFilters.addEventListener('click', () => {
      filters.search = '';
      filters.department = 'All';
      filters.location = 'All';
      filters.job_type = 'All';
      portalSearch.value = '';
      filterDepartment.value = 'All';
      filterLocation.value = 'All';
      filterJobType.value = 'All';
      loadOpenJobs();
    });

    btnCloseApplyModal.addEventListener('click', closeApplyModal);
    btnCancelApply.addEventListener('click', closeApplyModal);
    applyModal.addEventListener('click', (e) => {
      if (e.target === applyModal) closeApplyModal();
    });

    candResumeFile.addEventListener('change', handleResumeSelection);
    applicationForm.addEventListener('submit', handleApplicationSubmit);

    trackForm.addEventListener('submit', (e) => {
      e.preventDefault();
      runTrackingLookup();
    });

    document.querySelectorAll('.demo-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        trackAppId.value = btn.dataset.trackId || '';
        trackEmail.value = btn.dataset.trackEmail || '';
        trackPhone.value = '';
        runTrackingLookup();
      });
    });
  }

  function switchTab(tab) {
    if (tab === 'browse') {
      tabBrowse.classList.add('active');
      tabTrack.classList.remove('active');
      browseSection.style.display = 'block';
      trackSection.style.display = 'none';
    } else {
      tabTrack.classList.add('active');
      tabBrowse.classList.remove('active');
      browseSection.style.display = 'none';
      trackSection.style.display = 'block';
    }
  }

  async function loadMetrics() {
    try {
      const res = await fetch('/api/portal/metrics');
      const json = await res.json();
      if (json.success) {
        metricOpenJobs.textContent = json.data.open_jobs;
        metricDepartments.textContent = json.data.departments_count;
        metricLocations.textContent = json.data.locations_count;
        metricApplications.textContent = json.data.total_applications;
      }
    } catch (err) {
      console.error('Failed to load portal metrics:', err);
    }
  }

  async function loadOpenJobs() {
    try {
      portalJobsGrid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 2rem;">Loading open positions...</div>';
      const params = new URLSearchParams();
      if (filters.search) params.append('search', filters.search);
      if (filters.department !== 'All') params.append('department', filters.department);
      if (filters.location !== 'All') params.append('location', filters.location);
      if (filters.job_type !== 'All') params.append('job_type', filters.job_type);

      const res = await fetch(`/api/portal/jobs?${params.toString()}`);
      const json = await res.json();

      if (!filtersPopulated && json.filters) {
        populateDropdown(filterDepartment, json.filters.departments, 'All Departments');
        populateDropdown(filterLocation, json.filters.locations, 'All Locations');
        populateDropdown(filterJobType, json.filters.job_types, 'All Job Types');
        filtersPopulated = true;
      }

      if (!json.success || json.data.length === 0) {
        portalJobsGrid.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">🔍</div>
            <h3 class="empty-title">No Open Positions Match Your Filters</h3>
            <p class="empty-text">Try broadening your department, location, or job type criteria.</p>
          </div>
        `;
        return;
      }

      cachedJobs = json.data;
      portalJobsGrid.innerHTML = '';
      json.data.forEach(job => portalJobsGrid.appendChild(renderJobCard(job)));
    } catch (err) {
      console.error('Failed to load open jobs:', err);
      portalJobsGrid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: var(--danger);">Could not load open jobs.</div>';
    }
  }

  function populateDropdown(selectEl, items, defaultLabel) {
    selectEl.innerHTML = `<option value="All">${defaultLabel}</option>`;
    items.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item;
      opt.textContent = item;
      selectEl.appendChild(opt);
    });
  }

  function renderJobCard(job) {
    const card = document.createElement('div');
    card.className = 'posting-card';

    const skillsHtml = (job.skills || [])
      .map(s => `<span class="skill-tag skill-weight-${s.weight}">${escapeHtml(s.skill_name)}</span>`)
      .join('');

    card.innerHTML = `
      <div class="card-top">
        <div>
          <div style="font-size: 0.75rem; font-weight: 700; color: var(--primary); margin-bottom: 0.15rem;">${escapeHtml(job.id)}</div>
          <h3 class="card-title">${escapeHtml(job.title)}</h3>
        </div>
        <span class="status-badge status-published">
          <span class="status-dot dot-published"></span> Open
        </span>
      </div>

      <div class="card-meta-chips">
        <span class="meta-chip">🏢 ${escapeHtml(job.department)}</span>
        <span class="meta-chip">📍 ${escapeHtml(job.location)}</span>
        <span class="meta-chip">🕒 ${escapeHtml(job.job_type)}</span>
        <span class="meta-chip">💼 ${escapeHtml(job.experience_level)}</span>
        <span class="meta-chip">💵 ${escapeHtml(job.salary_range)}</span>
        ${job.blind_screening ? '<span class="meta-chip blind-badge">🕶️ Blind Screening Enabled</span>' : ''}
      </div>

      <p class="card-description">${escapeHtml(job.description || '')}</p>

      <div class="skills-block">
        <div class="skills-heading"><span>Key Competencies</span><span>${(job.skills || []).length} skills</span></div>
        <div class="skills-tags-wrap">${skillsHtml || '<span style="font-size:0.8rem; color:var(--neutral-400);">General qualifications</span>'}</div>
      </div>

      <div class="deadline-info deadline-active">
        <span>📅 Apply Before</span>
        <span>${escapeHtml(job.deadline)}</span>
      </div>

      <div class="card-actions">
        <button type="button" class="btn-primary btn-open-apply" style="width: 100%; justify-content: center;">
          🚀 Apply for this Position
        </button>
      </div>
    `;

    card.querySelector('.btn-open-apply').addEventListener('click', () => openApplyModal(job));
    return card;
  }

  function openApplyModal(job) {
    applicationForm.reset();
    selectedResume = null;
    resumeMetaPreview.style.display = 'none';
    resumeMetaPreview.innerHTML = '';
    clearFormAlert();

    document.getElementById('applyJobId').value = job.id;
    applyModalTitle.textContent = `Apply: ${job.title}`;
    applyModalSubtitle.textContent = `${job.id} • ${job.department} • ${job.location} • ${job.job_type}`;
    applyModal.classList.add('active');
  }

  function closeApplyModal() {
    applyModal.classList.remove('active');
  }

  function handleResumeSelection(e) {
    const file = e.target.files[0];
    selectedResume = null;
    resumeMetaPreview.style.display = 'none';
    clearFormAlert();

    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.pdf') && !lowerName.endsWith('.docx')) {
      showFormAlert('Invalid file format. Please select a PDF (.pdf) or Word (.docx) resume.', 'error');
      candResumeFile.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showFormAlert('Resume file exceeds the 5 MB size limit.', 'error');
      candResumeFile.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      selectedResume = {
        file_name: file.name,
        mime_type:
          file.type ||
          (lowerName.endsWith('.docx')
            ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            : 'application/pdf'),
        size: file.size,
        base64: reader.result
      };
      const kb = Math.max(1, Math.round(file.size / 1024));
      resumeMetaPreview.style.display = 'block';
      resumeMetaPreview.innerHTML = `<span class="file-meta-pill">📎 ${escapeHtml(file.name)} (${kb} KB) — Ready to upload</span>`;
    };
    reader.readAsDataURL(file);
  }

  async function handleApplicationSubmit(e) {
    e.preventDefault();
    clearFormAlert();

    if (!selectedResume) {
      showFormAlert('Please upload your resume in PDF or DOCX format.', 'error');
      return;
    }

    const payload = {
      job_posting_id: document.getElementById('applyJobId').value,
      full_name: document.getElementById('candFullName').value.trim(),
      email: document.getElementById('candEmail').value.trim(),
      phone: document.getElementById('candPhone').value.trim(),
      gender: document.getElementById('candGender').value,
      age: document.getElementById('candAge').value || null,
      education: document.getElementById('candEducation').value.trim(),
      experience_years: document.getElementById('candExperience').value || 0,
      skills: document.getElementById('candSkills').value.trim(),
      resume_file_name: selectedResume.file_name,
      resume_mime_type: selectedResume.mime_type,
      resume_size: selectedResume.size,
      resume_base64: selectedResume.base64,
      cover_letter: document.getElementById('candCoverLetter').value.trim()
    };

    try {
      const res = await fetch('/api/portal/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        showFormAlert(json.message || 'Could not submit application.', 'error');
        showToast(json.message || 'Submission blocked', 'error');
        return;
      }

      const appId = json.data.id;
      showToast(`Application submitted! Tracking ID: ${appId}`, 'success');
      showFormAlert(
        `✅ ${json.message} <button type="button" id="btnJumpToTrack" class="btn-card btn-card-primary" style="margin-left: 0.6rem;">🔎 Track ${escapeHtml(appId)}</button>`,
        'success',
        true
      );
      document.getElementById('btnJumpToTrack').addEventListener('click', () => {
        closeApplyModal();
        switchTab('track');
        trackAppId.value = appId;
        trackEmail.value = '';
        trackPhone.value = '';
        runTrackingLookup();
      });

      await loadMetrics();
    } catch (err) {
      console.error('Submit error:', err);
      showFormAlert('Network error while submitting application.', 'error');
    }
  }

  async function runTrackingLookup() {
    const idVal = trackAppId.value.trim();
    const emailVal = trackEmail.value.trim();
    const phoneVal = trackPhone.value.trim();

    if (!idVal && !emailVal && !phoneVal) {
      showToast('Enter an Application ID, Email, or Phone number to track.', 'warning');
      return;
    }

    try {
      const params = new URLSearchParams();
      if (idVal) params.append('application_id', idVal);
      if (emailVal) params.append('email', emailVal);
      if (phoneVal) params.append('phone', phoneVal);

      const res = await fetch(`/api/portal/applications/track?${params.toString()}`);
      const json = await res.json();

      if (!json.success || json.data.length === 0) {
        trackResults.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">❓</div>
            <h3 class="empty-title">No Matching Applications Found</h3>
            <p class="empty-text">Double-check your Application Tracking ID, email address, or phone number.</p>
          </div>
        `;
        return;
      }

      trackResults.innerHTML = '';
      json.data.forEach(app => trackResults.appendChild(renderTrackingCard(app)));
    } catch (err) {
      console.error('Tracking lookup error:', err);
      showToast('Error tracking application status', 'error');
    }
  }

  function renderTrackingCard(app) {
    const card = document.createElement('div');
    card.className = 'tracker-card';

    const stages = ['Applied', 'Screening', 'Shortlisted', 'Interview', 'Offer', 'Hired'];
    const isRejected = app.status === 'Rejected';
    const currentIndex = stages.indexOf(app.status);

    const stepperHtml = stages
      .map((stage, idx) => {
        let cls = 'step-item';
        if (isRejected && idx === 0) cls += ' done';
        else if (!isRejected && idx < currentIndex) cls += ' done';
        else if (!isRejected && idx === currentIndex) cls += ' current';
        return `<div class="${cls}">${idx + 1}. ${stage}</div>`;
      })
      .join('');

    const historyHtml = (app.status_history || [])
      .slice()
      .reverse()
      .map(item => `
        <div class="timeline-item">
          <div style="display:flex; justify-content:space-between; font-weight:700; color:var(--neutral-800);">
            <span>Stage: ${escapeHtml(item.status)}</span>
            <span style="font-size:0.75rem; color:var(--neutral-500); font-weight:500;">${formatDateTime(item.timestamp)}</span>
          </div>
          <div style="color:var(--neutral-600); margin-top:0.2rem;">${escapeHtml(item.note)}</div>
          <div style="font-size:0.75rem; color:var(--neutral-500); margin-top:0.15rem;">Updated by: ${escapeHtml(item.updated_by)}</div>
        </div>
      `)
      .join('');

    const badgeClass = isRejected ? 'status-closed' : app.status === 'Applied' ? 'status-paused' : 'status-published';
    const dotClass = isRejected ? 'dot-closed' : app.status === 'Applied' ? 'dot-paused' : 'dot-published';

    card.innerHTML = `
      <div class="card-top">
        <div>
          <div style="font-size: 0.78rem; font-weight: 700; color: var(--primary);">${escapeHtml(app.id)} &bull; ${escapeHtml(app.job_posting_id)}</div>
          <h3 style="font-size: 1.2rem; font-weight: 800; color: var(--neutral-900);">${escapeHtml(app.job_title)}</h3>
          <div style="font-size: 0.85rem; color: var(--neutral-500); margin-top: 0.15rem;">
            ${escapeHtml(app.department)} &bull; ${escapeHtml(app.location)} &bull; ${escapeHtml(app.job_type)}
          </div>
        </div>
        <span class="status-badge ${badgeClass}">
          <span class="status-dot ${dotClass}"></span> ${escapeHtml(app.status)}
        </span>
      </div>

      <div class="card-meta-chips" style="margin-top: 0.75rem;">
        <span class="meta-chip">👤 ${escapeHtml(app.candidate_name)}</span>
        <span class="meta-chip">✉️ ${escapeHtml(app.candidate_email)}</span>
        <span class="meta-chip">📞 ${escapeHtml(app.candidate_phone)}</span>
        <span class="meta-chip">📎 ${escapeHtml(app.resume_file_name)}</span>
        <span class="meta-chip">🕒 Applied: ${formatDateTime(app.applied_at)}</span>
      </div>

      ${isRejected
        ? '<div class="alert-box alert-error show" style="margin-top:0.75rem;">Application Status: Rejected — Thank you for applying to HireIQ.</div>'
        : `<div class="stepper">${stepperHtml}</div>`}

      <div style="margin-top: 0.75rem;">
        <h4 style="font-size: 0.85rem; font-weight: 700; color: var(--neutral-700); text-transform: uppercase; letter-spacing: 0.4px;">Real-Time Status History</h4>
        <div class="timeline-list">${historyHtml}</div>
      </div>
    `;

    return card;
  }

  function showFormAlert(message, type, isHtml = false) {
    applyFormAlert.className = `alert-box show ${type === 'success' ? 'alert-success' : 'alert-error'}`;
    if (isHtml) applyFormAlert.innerHTML = message;
    else applyFormAlert.textContent = message;
  }

  function clearFormAlert() {
    applyFormAlert.className = 'alert-box';
    applyFormAlert.textContent = '';
  }

  function formatDateTime(iso) {
    if (!iso) return 'N/A';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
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
