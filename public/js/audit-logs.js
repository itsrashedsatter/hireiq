document.addEventListener('DOMContentLoaded', () => {
  const filters = {
    keyword: '',
    action: 'All',
    role: 'All',
    date_from: '',
    date_to: ''
  };

  let cachedUsers = [];
  let validRoles = ['Admin', 'HR Manager', 'Recruiter', 'Hiring Manager', 'Interviewer'];

  // DOM Elements
  const metricTotalLogs = document.getElementById('metricTotalLogs');
  const metricStageChanges = document.getElementById('metricStageChanges');
  const metricReveals = document.getElementById('metricReveals');
  const metricBlindToggles = document.getElementById('metricBlindToggles');
  const metricGovernance = document.getElementById('metricGovernance');

  const filterKeyword = document.getElementById('filterKeyword');
  const filterAction = document.getElementById('filterAction');
  const filterRole = document.getElementById('filterRole');
  const filterDateFrom = document.getElementById('filterDateFrom');
  const filterDateTo = document.getElementById('filterDateTo');
  const btnClearAuditFilters = document.getElementById('btnClearAuditFilters');
  const btnExportCsv = document.getElementById('btnExportCsv');

  const auditTableBody = document.getElementById('auditTableBody');
  const filteredCountBadge = document.getElementById('filteredCountBadge');

  // Record Modal
  const logModal = document.getElementById('logModal');
  const btnOpenLogModal = document.getElementById('btnOpenLogModal');
  const btnCloseLogModal = document.getElementById('btnCloseLogModal');
  const btnCancelLogModal = document.getElementById('btnCancelLogModal');
  const auditLogForm = document.getElementById('auditLogForm');
  const logActorSelect = document.getElementById('logActorSelect');

  // Users Modal
  const usersModal = document.getElementById('usersModal');
  const btnOpenUsersModal = document.getElementById('btnOpenUsersModal');
  const btnCloseUsersModal = document.getElementById('btnCloseUsersModal');
  const btnDoneUsersModal = document.getElementById('btnDoneUsersModal');
  const usersRoleList = document.getElementById('usersRoleList');

  init();

  async function init() {
    bindEvents();
    await loadUsers();
    await refreshAll();
  }

  function bindEvents() {
    let timer;
    filterKeyword.addEventListener('input', (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        filters.keyword = e.target.value;
        loadAuditLogs();
      }, 220);
    });

    filterAction.addEventListener('change', (e) => {
      filters.action = e.target.value;
      loadAuditLogs();
    });

    filterRole.addEventListener('change', (e) => {
      filters.role = e.target.value;
      loadAuditLogs();
    });

    filterDateFrom.addEventListener('change', (e) => {
      filters.date_from = e.target.value;
      loadAuditLogs();
    });

    filterDateTo.addEventListener('change', (e) => {
      filters.date_to = e.target.value;
      loadAuditLogs();
    });

    btnClearAuditFilters.addEventListener('click', () => {
      filters.keyword = '';
      filters.action = 'All';
      filters.role = 'All';
      filters.date_from = '';
      filters.date_to = '';
      filterKeyword.value = '';
      filterAction.value = 'All';
      filterRole.value = 'All';
      filterDateFrom.value = '';
      filterDateTo.value = '';
      loadAuditLogs();
    });

    btnExportCsv.addEventListener('click', () => {
      const qs = buildFilterParams().toString();
      window.location.href = `/api/audit-logs/export${qs ? '?' + qs : ''}`;
      showToast('Exporting filtered audit logs as CSV...', 'success');
    });

    // Modals
    btnOpenLogModal.addEventListener('click', () => {
      auditLogForm.reset();
      logModal.classList.add('active');
    });
    btnCloseLogModal.addEventListener('click', () => logModal.classList.remove('active'));
    btnCancelLogModal.addEventListener('click', () => logModal.classList.remove('active'));
    logModal.addEventListener('click', (e) => {
      if (e.target === logModal) logModal.classList.remove('active');
    });

    btnOpenUsersModal.addEventListener('click', async () => {
      await loadUsers();
      renderUsersRoleList();
      usersModal.classList.add('active');
    });
    btnCloseUsersModal.addEventListener('click', () => usersModal.classList.remove('active'));
    btnDoneUsersModal.addEventListener('click', () => usersModal.classList.remove('active'));
    usersModal.addEventListener('click', (e) => {
      if (e.target === usersModal) usersModal.classList.remove('active');
    });

    auditLogForm.addEventListener('submit', handleLogFormSubmit);
  }

  function buildFilterParams() {
    const params = new URLSearchParams();
    if (filters.keyword.trim()) params.append('keyword', filters.keyword.trim());
    if (filters.action !== 'All') params.append('action', filters.action);
    if (filters.role !== 'All') params.append('role', filters.role);
    if (filters.date_from) params.append('date_from', filters.date_from);
    if (filters.date_to) params.append('date_to', filters.date_to);
    return params;
  }

  async function refreshAll() {
    await Promise.all([loadMetrics(), loadAuditLogs()]);
  }

  async function loadMetrics() {
    try {
      const res = await fetch('/api/audit-logs/metrics');
      const json = await res.json();
      if (json.success) {
        const m = json.data;
        metricTotalLogs.textContent = m.total;
        metricStageChanges.textContent = m.stage_changes;
        metricReveals.textContent = m.identity_reveals;
        metricBlindToggles.textContent = m.blind_mode_toggles;
        metricGovernance.textContent = m.hiring_decisions + m.offer_approvals + m.role_changes;
      }
    } catch (err) {
      console.error('Failed to load audit metrics:', err);
    }
  }

  async function loadUsers() {
    try {
      const res = await fetch('/api/audit-logs/users');
      const json = await res.json();
      if (json.success) {
        cachedUsers = json.data;
        if (Array.isArray(json.valid_roles)) validRoles = json.valid_roles;

        logActorSelect.innerHTML = '';
        cachedUsers.forEach(u => {
          const opt = document.createElement('option');
          opt.value = u.id;
          opt.textContent = `${u.name} (${u.role})`;
          logActorSelect.appendChild(opt);
        });
      }
    } catch (err) {
      console.error('Failed to load users:', err);
    }
  }

  async function loadAuditLogs() {
    try {
      auditTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:2rem;">Loading audit logs...</td></tr>';
      const qs = buildFilterParams().toString();
      const res = await fetch(`/api/audit-logs${qs ? '?' + qs : ''}`);
      const json = await res.json();

      if (!json.success || json.data.length === 0) {
        filteredCountBadge.textContent = '(0 entries)';
        auditTableBody.innerHTML = `
          <tr>
            <td colspan="7" style="text-align:center; padding:3rem; color:var(--neutral-500);">
              No audit log entries match the current filters.
            </td>
          </tr>
        `;
        return;
      }

      filteredCountBadge.textContent = `(${json.count} ${json.count === 1 ? 'entry' : 'entries'})`;
      auditTableBody.innerHTML = '';

      json.data.forEach(log => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td style="font-weight: 700; color: var(--primary); white-space: nowrap;">${escapeHtml(log.id)}</td>
          <td style="white-space: nowrap; font-size: 0.8rem; color: var(--neutral-600);">${formatDateTime(log.timestamp)}</td>
          <td>
            <div style="font-weight: 700; color: var(--neutral-900);">${escapeHtml(log.user)}</div>
            <span class="role-tag">${escapeHtml(log.role)}</span>
          </td>
          <td><span class="action-badge act-${escapeHtml(log.action)}">${escapeHtml(log.action)}</span></td>
          <td style="font-weight: 600;">${escapeHtml(log.target)}</td>
          <td>
            <div class="diff-box">
              <span class="diff-old">${escapeHtml(log.old_value)}</span>
              <span>&rarr;</span>
              <span class="diff-new">${escapeHtml(log.new_value)}</span>
            </div>
          </td>
          <td style="color: var(--neutral-600); font-size: 0.82rem; max-width: 280px;">${escapeHtml(log.details || '—')}</td>
        `;
        auditTableBody.appendChild(tr);
      });
    } catch (err) {
      console.error('Failed to load audit logs:', err);
      auditTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--danger); padding:2rem;">Error loading audit trail.</td></tr>';
    }
  }

  async function handleLogFormSubmit(e) {
    e.preventDefault();
    const actor = cachedUsers.find(u => u.id === logActorSelect.value) || {
      id: 'USR-101',
      name: 'Saad Bin Shadi Srabon',
      role: 'Admin'
    };

    const payload = {
      action: document.getElementById('logAction').value,
      user: actor.name,
      user_id: actor.id,
      role: actor.role,
      target: document.getElementById('logTarget').value.trim(),
      old_value: document.getElementById('logOldValue').value.trim() || '—',
      new_value: document.getElementById('logNewValue').value.trim(),
      details: document.getElementById('logDetails').value.trim()
    };

    try {
      const res = await fetch('/api/audit-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.message || 'Failed to record audit entry', 'error');
        return;
      }

      showToast(`Recorded ${json.data.id} (${json.data.action})`, 'success');
      logModal.classList.remove('active');
      await refreshAll();
    } catch (err) {
      showToast('Network error recording audit event', 'error');
    }
  }

  function renderUsersRoleList() {
    usersRoleList.innerHTML = '';
    cachedUsers.forEach(user => {
      const row = document.createElement('div');
      row.className = 'user-role-row';

      const options = validRoles
        .map(r => `<option value="${escapeHtml(r)}" ${r === user.role ? 'selected' : ''}>${escapeHtml(r)}</option>`)
        .join('');

      row.innerHTML = `
        <div>
          <div style="font-weight: 700; color: var(--neutral-900);">${escapeHtml(user.name)} <span style="font-size: 0.75rem; color: var(--primary);">(${escapeHtml(user.id)})</span></div>
          <div style="font-size: 0.78rem; color: var(--neutral-500);">${escapeHtml(user.email)} &bull; ${escapeHtml(user.department)}</div>
        </div>
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <select class="form-select role-select-item" style="padding: 0.45rem 0.7rem; font-size: 0.82rem;">${options}</select>
          <button type="button" class="btn-card btn-card-primary btn-save-role">Update Role</button>
        </div>
      `;

      row.querySelector('.btn-save-role').addEventListener('click', async () => {
        const newRole = row.querySelector('.role-select-item').value;
        if (newRole === user.role) {
          showToast('Role unchanged', 'info');
          return;
        }
        try {
          const res = await fetch(`/api/audit-logs/users/${encodeURIComponent(user.id)}/role`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              new_role: newRole,
              actor_name: 'Saad Bin Shadi Srabon',
              actor_role: 'Admin',
              actor_id: 'USR-101',
              reason: `Role updated via Audit Trail Console (${user.role} -> ${newRole})`
            })
          });
          const json = await res.json();
          if (res.ok && json.success) {
            showToast(`${json.message} (Logged as ${json.audit_log.id})`, 'success');
            await loadUsers();
            renderUsersRoleList();
            await refreshAll();
          } else {
            showToast(json.message || 'Could not update role', 'error');
          }
        } catch (err) {
          showToast('Error updating user role', 'error');
        }
      });

      usersRoleList.appendChild(row);
    });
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
