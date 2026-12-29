document.addEventListener('DOMContentLoaded', () => {
  const filters = {
    department: 'All',
    start_date: '',
    end_date: ''
  };

  const deptFilter = document.getElementById('srcDeptFilter');
  const startDateInput = document.getElementById('srcStartDate');
  const endDateInput = document.getElementById('srcEndDate');
  const btnReset = document.getElementById('btnResetSrcFilters');
  const btnExportCsv = document.getElementById('btnExportSourceCsv');

  const sourceTableBody = document.getElementById('sourceTableBody');
  const spendTableBody = document.getElementById('spendTableBody');
  const bestValueBadge = document.getElementById('bestValueBadge');

  // KPI elements
  const metricSpend = document.getElementById('metricSpend');
  const metricApps = document.getElementById('metricApps');
  const metricHires = document.getElementById('metricHires');
  const metricConv = document.getElementById('metricConv');
  const metricCph = document.getElementById('metricCph');

  // Modal
  const spendModal = document.getElementById('spendModal');
  const spendForm = document.getElementById('spendForm');
  const spendModalTitle = document.getElementById('spendModalTitle');
  const btnOpenSpendModal = document.getElementById('btnOpenSpendModal');
  const btnCloseSpendModal = document.getElementById('btnCloseSpendModal');
  const btnCancelSpendModal = document.getElementById('btnCancelSpendModal');
  const spendJobIdSelect = document.getElementById('spendJobId');

  init();

  async function init() {
    setupListeners();
    await loadPostingsDropdown();
    await loadReport();
  }

  function setupListeners() {
    deptFilter.addEventListener('change', (e) => {
      filters.department = e.target.value;
      loadReport();
    });
    startDateInput.addEventListener('change', (e) => {
      filters.start_date = e.target.value;
      loadReport();
    });
    endDateInput.addEventListener('change', (e) => {
      filters.end_date = e.target.value;
      loadReport();
    });
    btnReset.addEventListener('click', () => {
      filters.department = 'All';
      filters.start_date = '';
      filters.end_date = '';
      deptFilter.value = 'All';
      startDateInput.value = '';
      endDateInput.value = '';
      loadReport();
    });

    btnExportCsv.addEventListener('click', () => {
      const params = new URLSearchParams();
      if (filters.department !== 'All') params.append('department', filters.department);
      if (filters.start_date) params.append('start_date', filters.start_date);
      if (filters.end_date) params.append('end_date', filters.end_date);
      window.location.href = `/api/source-roi/export/csv?${params.toString()}`;
    });

    btnOpenSpendModal.addEventListener('click', openCreateSpendModal);
    btnCloseSpendModal.addEventListener('click', () => spendModal.classList.remove('active'));
    btnCancelSpendModal.addEventListener('click', () => spendModal.classList.remove('active'));
    spendModal.addEventListener('click', (e) => {
      if (e.target === spendModal) spendModal.classList.remove('active');
    });

    spendForm.addEventListener('submit', handleSpendSubmit);
  }

  async function loadPostingsDropdown() {
    try {
      const res = await API.getPostings({});
      if (!res.success) return;
      spendJobIdSelect.innerHTML = '<option value="">-- General Channel Spend --</option>';
      (res.data || []).forEach(job => {
        const opt = new Option(`[${job.id}] ${job.title} (${job.source})`, job.id);
        spendJobIdSelect.appendChild(opt);
      });
    } catch (err) {
      console.error('Error loading postings for spend modal:', err);
    }
  }

  async function loadReport() {
    try {
      const res = await API.getSourceReport(filters);
      if (!res.success) return showToast('Failed to load source ROI report', 'error');

      const { summary, sources, spend_entries } = res.data;

      metricSpend.textContent = `$${summary.total_spend.toLocaleString()}`;
      metricApps.textContent = summary.total_applications;
      metricHires.textContent = summary.total_hires;
      metricConv.textContent = `${summary.overall_conversion_rate}%`;
      metricCph.textContent = summary.overall_cost_per_hire !== null
        ? `$${summary.overall_cost_per_hire.toLocaleString()}`
        : 'N/A';

      if (summary.best_value_source) {
        bestValueBadge.style.display = 'inline-flex';
        bestValueBadge.textContent = `🏆 Lowest Cost-per-Hire: ${summary.best_value_source}`;
      } else {
        bestValueBadge.style.display = 'none';
      }

      renderCharts(sources);
      renderSourceTable(sources, summary.best_value_source);
      renderSpendTable(spend_entries);
    } catch (err) {
      console.error('Error loading source report:', err);
      showToast('Error loading source ROI data', 'error');
    }
  }

  function renderCharts(sources) {
    const labels = sources.map(s => s.source);

    HireIQCharts.renderBarChart('sourceVolumeChart', {
      labels,
      datasets: [
        { label: 'Applications', data: sources.map(s => s.applications), color: '#2563eb' },
        { label: 'Hires', data: sources.map(s => s.hires), color: '#10b981' }
      ]
    });

    HireIQCharts.renderBarChart('sourceCphChart', {
      labels,
      datasets: [
        { label: 'Cost-per-Hire ($)', data: sources.map(s => s.cost_per_hire ?? 0), color: '#8b5cf6' },
        { label: 'Total Spend ($)', data: sources.map(s => s.total_spend), color: '#f59e0b' }
      ]
    });
  }

  function renderSourceTable(sources, bestSource) {
    if (!sources || sources.length === 0) {
      sourceTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--neutral-500);">No source data matches selected filters.</td></tr>';
      return;
    }

    sourceTableBody.innerHTML = sources.map(s => `
      <tr>
        <td>
          <strong>${escapeHtml(s.source)}</strong>
          ${s.source === bestSource ? '<span class="roi-badge" style="margin-left:0.4rem;">Best ROI</span>' : ''}
        </td>
        <td>${s.postings_count}</td>
        <td>${s.applications}</td>
        <td><strong>${s.hires}</strong></td>
        <td>${s.conversion_rate}%</td>
        <td>$${s.total_spend.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        <td><strong>${s.cost_per_hire !== null ? `$${s.cost_per_hire.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'N/A (0 hires)'}</strong></td>
      </tr>
    `).join('');
  }

  function renderSpendTable(entries) {
    if (!entries || entries.length === 0) {
      spendTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--neutral-500);">No spend entries recorded for selected filters.</td></tr>';
      return;
    }

    spendTableBody.innerHTML = entries.map(c => `
      <tr>
        <td><strong>${escapeHtml(c.id)}</strong></td>
        <td>${escapeHtml(c.spend_date)}</td>
        <td><span class="meta-chip">🏷️ ${escapeHtml(c.source)}</span></td>
        <td>${c.job_posting_id ? `${escapeHtml(c.job_posting_id)} — ${escapeHtml(c.job_title)}` : 'General Campaign'}</td>
        <td><strong>$${Number(c.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></td>
        <td style="color:var(--neutral-600);">${escapeHtml(c.notes || '—')}</td>
        <td>
          <button class="btn-card btn-edit-spend" data-id="${escapeHtml(c.id)}" data-json='${escapeHtml(JSON.stringify(c))}'>✏️</button>
          <button class="btn-card btn-card-danger btn-del-spend" data-id="${escapeHtml(c.id)}">🗑️</button>
        </td>
      </tr>
    `).join('');

    spendTableBody.querySelectorAll('.btn-edit-spend').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = JSON.parse(btn.dataset.json);
        openEditSpendModal(item);
      });
    });

    spendTableBody.querySelectorAll('.btn-del-spend').forEach(btn => {
      btn.addEventListener('click', () => deleteSpend(btn.dataset.id));
    });
  }

  function openCreateSpendModal() {
    spendModalTitle.textContent = 'Log Recruitment Source Spend';
    spendForm.reset();
    document.getElementById('editSpendId').value = '';
    document.getElementById('spendDate').value = new Date().toISOString().split('T')[0];
    spendModal.classList.add('active');
  }

  function openEditSpendModal(item) {
    spendModalTitle.textContent = `Edit Spend Entry ${item.id}`;
    document.getElementById('editSpendId').value = item.id;
    document.getElementById('spendSource').value = item.source;
    document.getElementById('spendAmount').value = item.amount;
    document.getElementById('spendJobId').value = item.job_posting_id || '';
    document.getElementById('spendDate').value = item.spend_date || '';
    document.getElementById('spendNotes').value = item.notes || '';
    spendModal.classList.add('active');
  }

  async function handleSpendSubmit(e) {
    e.preventDefault();
    const editId = document.getElementById('editSpendId').value;
    const payload = {
      source: document.getElementById('spendSource').value,
      amount: parseFloat(document.getElementById('spendAmount').value),
      job_posting_id: document.getElementById('spendJobId').value || null,
      spend_date: document.getElementById('spendDate').value,
      notes: document.getElementById('spendNotes').value.trim()
    };

    try {
      const res = editId
        ? await API.updateSourceCost(editId, payload)
        : await API.createSourceCost(payload);

      if (res.success) {
        showToast(res.message, 'success');
        spendModal.classList.remove('active');
        await loadReport();
      } else {
        showToast(res.message || 'Could not save spend entry', 'error');
      }
    } catch (err) {
      showToast('Network error saving spend entry', 'error');
    }
  }

  async function deleteSpend(id) {
    if (!confirm(`Delete spend entry ${id}?`)) return;
    try {
      const res = await API.deleteSourceCost(id);
      if (res.success) {
        showToast(res.message, 'success');
        await loadReport();
      } else {
        showToast(res.message || 'Failed to delete', 'error');
      }
    } catch (err) {
      showToast('Error deleting spend entry', 'error');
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
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
});
