document.addEventListener('DOMContentLoaded', () => {
  const filters = {
    department: 'All',
    alert_type: 'All'
  };

  // KPI Elements
  const kpiActiveJobs = document.getElementById('kpiActiveJobs');
  const kpiTotalApplicants = document.getElementById('kpiTotalApplicants');
  const kpiShortlisted = document.getElementById('kpiShortlisted');
  const kpiTodaysInterviews = document.getElementById('kpiTodaysInterviews');
  const kpiPendingFeedback = document.getElementById('kpiPendingFeedback');
  const lastUpdatedLabel = document.getElementById('lastUpdatedLabel');

  // Filter Controls
  const filterDepartment = document.getElementById('filterDepartment');
  const filterAlertType = document.getElementById('filterAlertType');
  const btnClearFilters = document.getElementById('btnClearFilters');
  const btnRefreshDashboard = document.getElementById('btnRefreshDashboard');

  // Alert Elements
  const alertsTotalBadge = document.getElementById('alertsTotalBadge');
  const countAllAlerts = document.getElementById('countAllAlerts');
  const countOverdueApps = document.getElementById('countOverdueApps');
  const countPendingScorecards = document.getElementById('countPendingScorecards');
  const countExpiringOffers = document.getElementById('countExpiringOffers');
  const alertsListContainer = document.getElementById('alertsListContainer');
  const alertFilterPills = document.querySelectorAll('.alert-filter-pill');

  // Roles & Interviews Elements
  const rolesCountBadge = document.getElementById('rolesCountBadge');
  const rolesTableBody = document.getElementById('rolesTableBody');
  const todayDateBadge = document.getElementById('todayDateBadge');
  const todayInterviewsCountBadge = document.getElementById('todayInterviewsCountBadge');
  const todaysInterviewsContainer = document.getElementById('todaysInterviewsContainer');

  init();

  async function init() {
    bindEvents();
    await loadDashboardSummary(false);
  }

  function bindEvents() {
    filterDepartment.addEventListener('change', (e) => {
      filters.department = e.target.value;
      loadDashboardSummary(false);
    });

    filterAlertType.addEventListener('change', (e) => {
      filters.alert_type = e.target.value;
      syncAlertPillState();
      loadDashboardSummary(false);
    });

    alertFilterPills.forEach(pill => {
      pill.addEventListener('click', () => {
        filters.alert_type = pill.dataset.alertType || 'All';
        filterAlertType.value = filters.alert_type;
        syncAlertPillState();
        loadDashboardSummary(false);
      });
    });

    btnClearFilters.addEventListener('click', () => {
      filters.department = 'All';
      filters.alert_type = 'All';
      filterDepartment.value = 'All';
      filterAlertType.value = 'All';
      syncAlertPillState();
      loadDashboardSummary(true);
    });

    btnRefreshDashboard.addEventListener('click', () => {
      loadDashboardSummary(true);
    });
  }

  function syncAlertPillState() {
    alertFilterPills.forEach(pill => {
      const isMatch = (pill.dataset.alertType || 'All') === filters.alert_type;
      pill.classList.toggle('active-pill', isMatch);
    });
  }

  async function loadDashboardSummary(notifyUser = false) {
    try {
      const params = new URLSearchParams();
      if (filters.department && filters.department !== 'All') {
        params.append('department', filters.department);
      }
      if (filters.alert_type && filters.alert_type !== 'All') {
        params.append('alert_type', filters.alert_type);
      }

      const qs = params.toString();
      const res = await fetch(`/api/dashboard/summary${qs ? `?${qs}` : ''}`);
      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to fetch dashboard summary');
      }

      const summary = json.data;
      populateDepartmentOptions(summary.filters.departments || []);
      renderKpis(summary.kpis, summary.generated_at);
      renderAlerts(summary.alerts);
      renderRolesTable(summary.applicants_per_role || []);
      renderTodaysInterviews(summary.todays_interviews || [], summary.today);

      if (notifyUser) {
        showToast('Dashboard metrics and alerts refreshed.', 'success');
      }
    } catch (err) {
      console.error('Error loading dashboard summary:', err);
      showToast(err.message || 'Could not refresh dashboard summary.', 'error');
    }
  }

  function populateDepartmentOptions(departments) {
    const current = filters.department;
    filterDepartment.innerHTML = '<option value="All">All Departments</option>';
    departments.forEach(dept => {
      const opt = document.createElement('option');
      opt.value = dept;
      opt.textContent = dept;
      filterDepartment.appendChild(opt);
    });
    filterDepartment.value = departments.includes(current) ? current : 'All';
  }

  function renderKpis(kpis, generatedAt) {
    kpiActiveJobs.textContent = kpis.active_jobs ?? 0;
    kpiTotalApplicants.textContent = kpis.total_applicants ?? 0;
    kpiShortlisted.textContent = kpis.shortlisted_count ?? 0;
    kpiTodaysInterviews.textContent = kpis.todays_interviews_count ?? 0;
    kpiPendingFeedback.textContent = kpis.pending_feedback_count ?? 0;

    const syncedTime = generatedAt ? new Date(generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Just now';
    lastUpdatedLabel.textContent = `🕒 Updated ${syncedTime}`;
  }

  function renderAlerts(alerts) {
    const counts = alerts.counts || { overdue_applications: 0, pending_scorecards: 0, expiring_offers: 0 };
    const allCount = counts.overdue_applications + counts.pending_scorecards + counts.expiring_offers;

    countAllAlerts.textContent = allCount;
    countOverdueApps.textContent = counts.overdue_applications;
    countPendingScorecards.textContent = counts.pending_scorecards;
    countExpiringOffers.textContent = counts.expiring_offers;

    const items = alerts.items || [];
    alertsTotalBadge.textContent = `${items.length} Action${items.length === 1 ? '' : 's'}`;
    alertsTotalBadge.className = `status-badge ${items.length > 0 ? 'status-closed' : 'status-published'}`;

    if (items.length === 0) {
      alertsListContainer.innerHTML = `
        <div class="panel-empty">
          <strong>All caught up!</strong> No pending-action alerts match the current filter selection.
        </div>
      `;
      return;
    }

    alertsListContainer.innerHTML = items.map(alert => {
      const sevClass = `sev-${escapeHtml(alert.severity || 'medium')}`;
      const typeClass = `type-${escapeHtml(alert.type)}`;
      const catClass = `cat-${escapeHtml(alert.type)}`;

      const extraMeta = [];
      if (alert.reference_id) extraMeta.push(`<span class="meta-chip">🔖 ${escapeHtml(alert.reference_id)}</span>`);
      if (alert.department) extraMeta.push(`<span class="meta-chip">🏢 ${escapeHtml(alert.department)}</span>`);
      if (alert.job_title) extraMeta.push(`<span class="meta-chip">💼 ${escapeHtml(alert.job_title)}</span>`);
      if (alert.panelist) extraMeta.push(`<span class="meta-chip">🧑‍⚖️ ${escapeHtml(alert.panelist)}</span>`);
      if (alert.expiry_date) extraMeta.push(`<span class="meta-chip">📅 Expires ${escapeHtml(alert.expiry_date)}</span>`);

      return `
        <div class="alert-item-card ${typeClass}">
          <div class="alert-main">
            <div class="alert-badges-row">
              <span class="severity-badge ${sevClass}">${escapeHtml(alert.severity || 'medium')}</span>
              <span class="cat-badge ${catClass}">${escapeHtml(alert.category_label)}</span>
            </div>
            <div class="alert-title">${escapeHtml(alert.title)}</div>
            <div class="alert-message">${escapeHtml(alert.message)}</div>
            <div class="alert-meta-row">${extraMeta.join('')}</div>
          </div>
          <div>
            <a href="${escapeHtml(alert.action_url || '/dashboard')}" class="btn-card btn-card-primary alert-action-link">
              ${escapeHtml(alert.action_label || 'Take Action')} &rarr;
            </a>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderRolesTable(roles) {
    rolesCountBadge.textContent = `${roles.length} Role${roles.length === 1 ? '' : 's'}`;

    if (roles.length === 0) {
      rolesTableBody.innerHTML = `
        <tr>
          <td colspan="7" class="panel-empty">No job roles found for the selected department filter.</td>
        </tr>
      `;
      return;
    }

    rolesTableBody.innerHTML = roles.map(role => {
      const rate = role.total_applicants > 0
        ? Math.round((role.shortlisted_count / role.total_applicants) * 100)
        : 0;

      const statusLower = String(role.status || '').toLowerCase();
      let statusClass = 'status-published';
      let dotClass = 'dot-published';
      if (statusLower === 'paused') {
        statusClass = 'status-paused';
        dotClass = 'dot-paused';
      } else if (statusLower === 'closed') {
        statusClass = 'status-closed';
        dotClass = 'dot-closed';
      }

      return `
        <tr>
          <td><strong>${escapeHtml(role.job_id)}</strong></td>
          <td>
            <div style="font-weight: 700; color: var(--neutral-900);">${escapeHtml(role.title)}</div>
            <div style="font-size: 0.76rem; color: var(--neutral-500);">${escapeHtml(role.department)} &bull; ${escapeHtml(role.job_type)}</div>
          </td>
          <td>
            <span class="status-badge ${statusClass}">
              <span class="status-dot ${dotClass}"></span>${escapeHtml(role.status)}
            </span>
          </td>
          <td class="num-cell">${role.total_applicants}</td>
          <td class="num-cell">${role.shortlisted_count}</td>
          <td>
            <div class="progress-mini">
              <div class="progress-track">
                <div class="progress-fill" style="width: ${rate}%;"></div>
              </div>
              <span style="font-size: 0.75rem; font-weight: 700; color: var(--neutral-600);">${rate}%</span>
            </div>
          </td>
          <td>
            <a href="/blind-screening" class="btn-card" style="text-decoration: none;">Screen</a>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderTodaysInterviews(interviews, todayStr) {
    todayDateBadge.textContent = todayStr || 'Today';
    todayInterviewsCountBadge.textContent = `${interviews.length} Scheduled`;

    if (interviews.length === 0) {
      todaysInterviewsContainer.innerHTML = `
        <div class="panel-empty">
          No interviews scheduled for today (${escapeHtml(todayStr || 'Today')}) under this filter.
        </div>
      `;
      return;
    }

    todaysInterviewsContainer.innerHTML = interviews.map(item => {
      const statusLower = String(item.status || 'scheduled').toLowerCase();
      const statusClass =
        statusLower === 'rescheduled'
          ? 'status-rescheduled'
          : statusLower === 'completed'
            ? 'status-completed'
            : 'status-scheduled';

      return `
        <div class="interview-card">
          <div class="interview-top">
            <span class="interview-time">⏰ ${escapeHtml(item.time)}</span>
            <span class="status-badge ${statusClass}">${escapeHtml(item.status)}</span>
          </div>
          <div class="interview-candidate">${escapeHtml(item.candidate)}</div>
          <div class="interview-role">${escapeHtml(item.job)} &bull; ${escapeHtml(item.round_name)}</div>
          <div class="interview-meta">
            <span class="meta-chip">🏢 ${escapeHtml(item.department)}</span>
            <span class="meta-chip">🧑‍⚖️ ${escapeHtml(item.panelist)}</span>
            <span class="meta-chip">📍 ${escapeHtml(item.mode)}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3200);
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
});
