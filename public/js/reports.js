document.addEventListener('DOMContentLoaded', () => {
  const filters = {
    department: 'All',
    start_date: '',
    end_date: ''
  };

  const deptFilter = document.getElementById('repDeptFilter');
  const startDateInput = document.getElementById('repStartDate');
  const endDateInput = document.getElementById('repEndDate');
  const btnReset = document.getElementById('btnResetRepFilters');
  const btnExportCsv = document.getElementById('btnExportAnalyticsCsv');
  const btnExportPdf = document.getElementById('btnExportAnalyticsPdf');

  const repApps = document.getElementById('repApps');
  const repHires = document.getElementById('repHires');
  const repAvgDays = document.getElementById('repAvgDays');
  const repYield = document.getElementById('repYield');
  const repReqs = document.getElementById('repReqs');

  const funnelTableBody = document.getElementById('funnelTableBody');
  const roleTableBody = document.getElementById('roleTableBody');
  const deptTableBody = document.getElementById('deptTableBody');

  init();

  async function init() {
    setupListeners();
    await loadAnalytics();
  }

  function setupListeners() {
    deptFilter.addEventListener('change', (e) => {
      filters.department = e.target.value;
      loadAnalytics();
    });
    startDateInput.addEventListener('change', (e) => {
      filters.start_date = e.target.value;
      loadAnalytics();
    });
    endDateInput.addEventListener('change', (e) => {
      filters.end_date = e.target.value;
      loadAnalytics();
    });
    btnReset.addEventListener('click', () => {
      filters.department = 'All';
      filters.start_date = '';
      filters.end_date = '';
      deptFilter.value = 'All';
      startDateInput.value = '';
      endDateInput.value = '';
      loadAnalytics();
    });

    btnExportCsv.addEventListener('click', () => {
      const params = new URLSearchParams();
      if (filters.department !== 'All') params.append('department', filters.department);
      if (filters.start_date) params.append('start_date', filters.start_date);
      if (filters.end_date) params.append('end_date', filters.end_date);
      window.location.href = `/api/analytics/reports/export/csv?${params.toString()}`;
    });

    btnExportPdf.addEventListener('click', () => {
      window.print();
    });
  }

  async function loadAnalytics() {
    try {
      const res = await API.getAnalyticsReports(filters);
      if (!res.success) return showToast('Failed to load analytics report', 'error');

      const { summary, funnel, time_to_hire_by_role, department_progress } = res.data;

      repApps.textContent = summary.total_applications;
      repHires.textContent = summary.total_hires;
      repAvgDays.textContent = `${summary.avg_time_to_hire}d`;
      repYield.textContent = `${summary.funnel_yield_rate}%`;
      repReqs.textContent = summary.approved_requisitions;

      renderCharts(funnel, time_to_hire_by_role, department_progress);
      renderFunnelTable(funnel);
      renderRoleTable(time_to_hire_by_role);
      renderDepartmentTable(department_progress);
    } catch (err) {
      console.error('Error loading analytics:', err);
      showToast('Error loading analytics data', 'error');
    }
  }

  function renderCharts(funnel, roles, depts) {
    HireIQCharts.renderBarChart('funnelChart', {
      labels: funnel.map(f => f.stage),
      datasets: [
        { label: 'Candidates', data: funnel.map(f => f.count), color: '#2563eb' }
      ],
      horizontal: true
    });

    const hiredRoles = roles.filter(r => r.avg_days !== null);
    HireIQCharts.renderBarChart('timeToHireChart', {
      labels: hiredRoles.map(r => r.title),
      datasets: [
        { label: 'Avg Days to Hire', data: hiredRoles.map(r => r.avg_days), color: '#8b5cf6' }
      ],
      yUnit: 'd'
    });

    HireIQCharts.renderBarChart('deptProgressChart', {
      labels: depts.map(d => d.department),
      datasets: [
        { label: 'Applications', data: depts.map(d => d.applications), color: '#3b82f6' },
        { label: 'Interviewed', data: depts.map(d => d.interviewed), color: '#f59e0b' },
        { label: 'Hires', data: depts.map(d => d.hires), color: '#10b981' }
      ]
    });
  }

  function renderFunnelTable(funnel) {
    funnelTableBody.innerHTML = funnel.map(f => `
      <tr>
        <td><strong>${escapeHtml(f.stage)}</strong></td>
        <td>${f.count}</td>
        <td>
          <span class="progress-track"><span class="progress-fill" style="width:${Math.min(100, f.step_pass_rate)}%; background:#2563eb;"></span></span>
          <strong>${f.step_pass_rate}%</strong>
        </td>
        <td>${f.overall_rate}%</td>
      </tr>
    `).join('');
  }

  function renderRoleTable(roles) {
    if (!roles || roles.length === 0) {
      roleTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--neutral-500);">No role activity matches selected filters.</td></tr>';
      return;
    }

    roleTableBody.innerHTML = roles.map(r => `
      <tr>
        <td><strong>${escapeHtml(r.job_posting_id)}</strong></td>
        <td>${escapeHtml(r.title)}</td>
        <td>${escapeHtml(r.department)}</td>
        <td>${r.applications}</td>
        <td><strong>${r.hires}</strong></td>
        <td><strong>${r.avg_days !== null ? `${r.avg_days} days` : 'Pending Hire'}</strong></td>
        <td>${r.min_days !== null ? `${r.min_days}d / ${r.max_days}d` : '—'}</td>
      </tr>
    `).join('');
  }

  function renderDepartmentTable(depts) {
    if (!depts || depts.length === 0) {
      deptTableBody.innerHTML = '<tr><td colspan="9" style="text-align:center; color:var(--neutral-500);">No department records match selected filters.</td></tr>';
      return;
    }

    deptTableBody.innerHTML = depts.map(d => `
      <tr>
        <td><strong>${escapeHtml(d.department)}</strong></td>
        <td>${d.approved_requisitions}</td>
        <td>${d.target_headcount}</td>
        <td>${d.job_postings}</td>
        <td>${d.applications}</td>
        <td>${d.interviewed}</td>
        <td><strong>${d.hires}</strong></td>
        <td>
          <span class="progress-track"><span class="progress-fill" style="width:${Math.min(100, d.fill_rate)}%;"></span></span>
          ${d.fill_rate}%
        </td>
        <td>${d.avg_time_to_hire !== null ? `${d.avg_time_to_hire} days` : '—'}</td>
      </tr>
    `).join('');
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
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
});
