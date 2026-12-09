document.addEventListener('DOMContentLoaded', () => {
  // State
  let activeRole = 'HR'; // 'HR' or 'HM'
  const currentFilters = {
    search: '',
    status: 'All',
    department: 'All',
    priority: 'All'
  };

  // DOM Elements
  const container = document.getElementById('requisitionsContainer');
  const searchInput = document.getElementById('reqSearchInput');
  const statusFilter = document.getElementById('reqStatusFilter');
  const deptFilter = document.getElementById('reqDeptFilter');
  const priorityFilter = document.getElementById('reqPriorityFilter');

  // Metrics
  const metricTotal = document.getElementById('metricReqTotal');
  const metricPending = document.getElementById('metricReqPending');
  const metricApproved = document.getElementById('metricReqApproved');
  const metricChanges = document.getElementById('metricReqChanges');
  const metricRejected = document.getElementById('metricReqRejected');

  // Role Switcher
  const roleHR = document.getElementById('roleHR');
  const roleHM = document.getElementById('roleHM');

  // Create / Edit Modal
  const reqModal = document.getElementById('reqModal');
  const reqModalTitle = document.getElementById('reqModalTitle');
  const reqForm = document.getElementById('reqForm');
  const btnNewRequisition = document.getElementById('btnNewRequisition');
  const btnCloseReqModal = document.getElementById('btnCloseReqModal');
  const btnCancelReqModal = document.getElementById('btnCancelReqModal');
  const resubmitNoteGroup = document.getElementById('resubmitNoteGroup');

  // HR Review Modal
  const reviewModal = document.getElementById('reviewModal');
  const reviewModalTitle = document.getElementById('reviewModalTitle');
  const reviewForm = document.getElementById('reviewForm');
  const reviewSummary = document.getElementById('reviewSummary');
  const reviewReasonLabel = document.getElementById('reviewReasonLabel');
  const reviewReasonInput = document.getElementById('reviewReasonInput');
  const reviewReasonHelp = document.getElementById('reviewReasonHelp');
  const btnConfirmReview = document.getElementById('btnConfirmReview');
  const btnCloseReviewModal = document.getElementById('btnCloseReviewModal');
  const btnCancelReviewModal = document.getElementById('btnCancelReviewModal');

  // Details Modal
  const reqDetailsModal = document.getElementById('reqDetailsModal');
  const reqDetailsBody = document.getElementById('reqDetailsBody');
  const btnCloseReqDetails = document.getElementById('btnCloseReqDetails');

  init();

  async function init() {
    setupEventListeners();
    await refreshAll();
  }

  function setupEventListeners() {
    let searchTimer;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        currentFilters.search = e.target.value;
        loadRequisitions();
      }, 220);
    });

    statusFilter.addEventListener('change', (e) => {
      currentFilters.status = e.target.value;
      loadRequisitions();
    });

    deptFilter.addEventListener('change', (e) => {
      currentFilters.department = e.target.value;
      loadRequisitions();
    });

    priorityFilter.addEventListener('change', (e) => {
      currentFilters.priority = e.target.value;
      loadRequisitions();
    });

    roleHR.addEventListener('click', () => switchRole('HR'));
    roleHM.addEventListener('click', () => switchRole('HM'));

    btnNewRequisition.addEventListener('click', openCreateModal);
    btnCloseReqModal.addEventListener('click', () => closeModal(reqModal));
    btnCancelReqModal.addEventListener('click', () => closeModal(reqModal));

    btnCloseReviewModal.addEventListener('click', () => closeModal(reviewModal));
    btnCancelReviewModal.addEventListener('click', () => closeModal(reviewModal));

    btnCloseReqDetails.addEventListener('click', () => closeModal(reqDetailsModal));

    [reqModal, reviewModal, reqDetailsModal].forEach(modal => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal(modal);
      });
    });

    reqForm.addEventListener('submit', handleRequisitionSubmit);
    reviewForm.addEventListener('submit', handleReviewSubmit);
  }

  function switchRole(role) {
    activeRole = role;
    roleHR.classList.toggle('active', role === 'HR');
    roleHM.classList.toggle('active', role === 'HM');
    loadRequisitions();
    showToast(
      role === 'HR'
        ? 'Switched to HR Manager perspective (Approve / Reject / Request Changes)'
        : 'Switched to Hiring Manager perspective (Submit / Revise & Resubmit)',
      'info'
    );
  }

  async function refreshAll() {
    await Promise.all([loadMetrics(), loadRequisitions()]);
  }

  async function loadMetrics() {
    try {
      const res = await API.getRequisitionMetrics();
      if (res.success) {
        const m = res.data;
        metricTotal.textContent = m.total;
        metricPending.textContent = m.pending;
        metricApproved.textContent = m.approved;
        metricChanges.textContent = m.changes_requested;
        metricRejected.textContent = m.rejected;
      }
    } catch (err) {
      console.error('Error loading requisition metrics:', err);
    }
  }

  async function loadRequisitions() {
    try {
      container.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 2rem;">Loading requisitions...</div>';
      const res = await API.getRequisitions(currentFilters);

      if (!res.success || res.data.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">📋</div>
            <h3 class="empty-title">No Vacancy Requisitions Found</h3>
            <p class="empty-text">Adjust your search or filters, or click "+ Submit Vacancy Request" to create one.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = '';
      res.data.forEach(req => {
        container.appendChild(renderRequisitionCard(req));
      });
    } catch (err) {
      console.error('Error loading requisitions:', err);
      container.innerHTML = '<div style="grid-column: 1/-1; color: var(--danger); text-align: center;">Failed to load requisitions.</div>';
    }
  }

  function getStatusMeta(status) {
    switch (status) {
      case 'Approved':
        return { badge: 'status-approved', dot: 'dot-approved', label: 'Approved' };
      case 'Changes Requested':
        return { badge: 'status-changes', dot: 'dot-changes', label: 'Changes Requested' };
      case 'Rejected':
        return { badge: 'status-rejected', dot: 'dot-rejected', label: 'Rejected' };
      default:
        return { badge: 'status-pending', dot: 'dot-pending', label: 'Pending Review' };
    }
  }

  function renderRequisitionCard(req) {
    const card = document.createElement('div');
    card.className = 'posting-card';

    const statusMeta = getStatusMeta(req.status);
    const priorityClass =
      req.priority === 'Urgent' ? 'priority-urgent' : req.priority === 'High' ? 'priority-high' : '';

    let calloutHtml = '';
    if (req.status === 'Changes Requested' && req.review_notes) {
      calloutHtml = `
        <div class="feedback-callout feedback-changes">
          <strong>✏️ HR Requested Changes:</strong> ${escapeHtml(req.review_notes)}
        </div>
      `;
    } else if (req.status === 'Rejected' && req.rejection_reason) {
      calloutHtml = `
        <div class="feedback-callout feedback-rejected">
          <strong>❌ Rejection Reason:</strong> ${escapeHtml(req.rejection_reason)}
        </div>
      `;
    } else if (req.status === 'Approved' && req.review_notes) {
      calloutHtml = `
        <div class="feedback-callout feedback-approved">
          <strong>✅ HR Approval Note:</strong> ${escapeHtml(req.review_notes)}
        </div>
      `;
    }

    // Build action buttons according to active role & status
    let actionButtonsHtml = `<button class="btn-card btn-card-primary btn-req-view" data-id="${escapeHtml(req.id)}">👁️ Details</button>`;

    if (activeRole === 'HR') {
      if (req.status === 'Pending' || req.status === 'Changes Requested') {
        actionButtonsHtml += `
          <button class="btn-card btn-approve btn-hr-action" data-id="${escapeHtml(req.id)}" data-action="approve">✅ Approve</button>
          <button class="btn-card btn-changes btn-hr-action" data-id="${escapeHtml(req.id)}" data-action="request_changes">✏️ Changes</button>
          <button class="btn-card btn-card-danger btn-hr-action" data-id="${escapeHtml(req.id)}" data-action="reject">🛑 Reject</button>
        `;
      }
    } else {
      // Hiring Manager View
      if (req.status === 'Pending' || req.status === 'Changes Requested') {
        const label = req.status === 'Changes Requested' ? '✏️ Revise & Resubmit' : '✏️ Edit';
        actionButtonsHtml += `<button class="btn-card btn-req-edit" data-id="${escapeHtml(req.id)}">${label}</button>`;
      }
    }

    if (req.status === 'Approved') {
      actionButtonsHtml += `
        <a href="/?requisition_id=${encodeURIComponent(req.id)}" class="btn-card btn-card-primary" style="text-decoration:none; margin-left:auto;" title="Create a job posting from this approved requisition">
          📌 Create Job Posting &rarr;
        </a>
      `;
    } else {
      actionButtonsHtml += `
        <button class="btn-card btn-card-danger btn-req-delete" data-id="${escapeHtml(req.id)}" title="Delete requisition" style="margin-left:auto;">🗑️</button>
      `;
    }

    card.innerHTML = `
      <div class="card-top">
        <div>
          <div style="font-size: 0.75rem; font-weight: 700; color: var(--primary); margin-bottom: 0.2rem;">${escapeHtml(req.id)}</div>
          <h3 class="card-title">${escapeHtml(req.title)}</h3>
        </div>
        <span class="status-badge ${statusMeta.badge}">
          <span class="status-dot ${statusMeta.dot}"></span>
          ${escapeHtml(statusMeta.label)}
        </span>
      </div>

      <div class="card-meta-chips">
        <span class="meta-chip">🏢 ${escapeHtml(req.department)}</span>
        <span class="meta-chip">👥 Headcount: ${escapeHtml(req.headcount)}</span>
        <span class="meta-chip">💵 ${escapeHtml(req.budget_range)}</span>
        <span class="meta-chip ${priorityClass}">⚡ ${escapeHtml(req.priority || 'Normal')}</span>
      </div>

      <div style="font-size: 0.8rem; color: var(--neutral-500); margin-bottom: 0.65rem;">
        <strong>Requested by:</strong> ${escapeHtml(req.requested_by || 'Hiring Manager')}
        ${req.reviewed_by ? `<br><strong>Reviewed by:</strong> ${escapeHtml(req.reviewed_by)}` : ''}
      </div>

      <p class="card-description">${escapeHtml(req.justification)}</p>

      ${calloutHtml}

      <div class="card-actions" style="flex-wrap: wrap;">
        ${actionButtonsHtml}
      </div>
    `;

    card.querySelector('.btn-req-view').addEventListener('click', () => openDetailsModal(req.id));

    card.querySelectorAll('.btn-hr-action').forEach(btn => {
      btn.addEventListener('click', () => {
        openReviewModal(req, btn.dataset.action);
      });
    });

    const editBtn = card.querySelector('.btn-req-edit');
    if (editBtn) {
      editBtn.addEventListener('click', () => openEditModal(req.id));
    }

    const delBtn = card.querySelector('.btn-req-delete');
    if (delBtn) {
      delBtn.addEventListener('click', () => confirmDelete(req.id, req.title));
    }

    return card;
  }

  // --- CREATE / EDIT MODAL ---
  function openCreateModal() {
    reqModalTitle.textContent = 'Submit Vacancy Requisition';
    document.getElementById('btnSubmitReq').textContent = 'Submit Requisition';
    reqForm.reset();
    document.getElementById('editReqId').value = '';
    document.getElementById('reqHeadcount').value = 1;
    document.getElementById('reqRequestedBy').value = 'Alex Morgan (Engineering Manager)';
    resubmitNoteGroup.style.display = 'none';
    openModal(reqModal);
  }

  async function openEditModal(id) {
    try {
      const res = await API.getRequisitionById(id);
      if (!res.success) return showToast('Could not load requisition', 'error');

      const req = res.data;
      reqModalTitle.textContent =
        req.status === 'Changes Requested' ? `Revise & Resubmit ${req.id}` : `Edit Requisition ${req.id}`;
      document.getElementById('btnSubmitReq').textContent =
        req.status === 'Changes Requested' ? 'Resubmit for Approval' : 'Save Changes';

      document.getElementById('editReqId').value = req.id;
      document.getElementById('reqTitle').value = req.title;
      document.getElementById('reqDepartment').value = req.department;
      document.getElementById('reqHeadcount').value = req.headcount;
      document.getElementById('reqBudget').value = req.budget_range;
      document.getElementById('reqPriority').value = req.priority || 'Normal';
      document.getElementById('reqRequestedBy').value = req.requested_by || '';
      document.getElementById('reqJustification').value = req.justification || '';
      document.getElementById('reqResubmitNote').value = '';
      resubmitNoteGroup.style.display = req.status === 'Changes Requested' ? 'flex' : 'none';

      openModal(reqModal);
    } catch (err) {
      showToast('Error loading requisition', 'error');
    }
  }

  async function handleRequisitionSubmit(e) {
    e.preventDefault();
    const editId = document.getElementById('editReqId').value;

    const payload = {
      title: document.getElementById('reqTitle').value.trim(),
      department: document.getElementById('reqDepartment').value,
      headcount: parseInt(document.getElementById('reqHeadcount').value, 10) || 1,
      budget_range: document.getElementById('reqBudget').value.trim(),
      priority: document.getElementById('reqPriority').value,
      requested_by: document.getElementById('reqRequestedBy').value.trim(),
      justification: document.getElementById('reqJustification').value.trim(),
      resubmit_note: document.getElementById('reqResubmitNote').value.trim()
    };

    try {
      const res = editId
        ? await API.updateRequisition(editId, payload)
        : await API.createRequisition(payload);

      if (res.success) {
        showToast(res.message, 'success');
        closeModal(reqModal);
        refreshAll();
      } else {
        showToast(res.message || 'Operation failed', 'error');
      }
    } catch (err) {
      showToast('Network error saving requisition', 'error');
    }
  }

  // --- HR REVIEW MODAL ---
  function openReviewModal(req, action) {
    document.getElementById('reviewReqId').value = req.id;
    document.getElementById('reviewActionType').value = action;
    reviewReasonInput.value = '';

    reviewSummary.innerHTML = `
      <div><strong>${escapeHtml(req.id)} &mdash; ${escapeHtml(req.title)}</strong></div>
      <div style="color: var(--neutral-600); margin-top: 0.25rem;">
        ${escapeHtml(req.department)} &bull; Headcount: ${escapeHtml(req.headcount)} &bull; Budget: ${escapeHtml(req.budget_range)}
      </div>
      <div style="color: var(--neutral-600); margin-top: 0.25rem;">Requested by: ${escapeHtml(req.requested_by)}</div>
    `;

    if (action === 'approve') {
      reviewModalTitle.textContent = `Approve Requisition ${req.id}`;
      reviewReasonLabel.textContent = 'Approval Notes (Optional)';
      reviewReasonInput.required = false;
      reviewReasonInput.placeholder = 'Optional note for recruiters...';
      reviewReasonHelp.textContent = 'Approving unlocks this requisition for Job Posting creation (F2).';
      btnConfirmReview.textContent = 'Confirm Approval';
      btnConfirmReview.style.background = '#10b981';
    } else if (action === 'request_changes') {
      reviewModalTitle.textContent = `Request Changes for ${req.id}`;
      reviewReasonLabel.textContent = 'Feedback / Requested Changes *';
      reviewReasonInput.required = true;
      reviewReasonInput.placeholder = 'Explain what budget, headcount, or justification updates are needed...';
      reviewReasonHelp.textContent = 'The hiring manager can revise and resubmit once changes are requested.';
      btnConfirmReview.textContent = 'Send Change Request';
      btnConfirmReview.style.background = '#f97316';
    } else {
      reviewModalTitle.textContent = `Reject Requisition ${req.id}`;
      reviewReasonLabel.textContent = 'Rejection Reason *';
      reviewReasonInput.required = true;
      reviewReasonInput.placeholder = 'Provide a clear reason for rejecting this vacancy request...';
      reviewReasonHelp.textContent = 'Rejected requisitions cannot be converted into job postings.';
      btnConfirmReview.textContent = 'Confirm Rejection';
      btnConfirmReview.style.background = '#ef4444';
    }

    openModal(reviewModal);
  }

  async function handleReviewSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('reviewReqId').value;
    const action = document.getElementById('reviewActionType').value;
    const reviewer = document.getElementById('reviewerName').value.trim();
    const text = reviewReasonInput.value.trim();

    const payload = {
      action,
      reviewed_by: reviewer,
      reason: action === 'reject' ? text : undefined,
      notes: action !== 'reject' ? text : undefined
    };

    try {
      const res = await API.reviewRequisition(id, payload);
      if (res.success) {
        showToast(res.message, 'success');
        closeModal(reviewModal);
        refreshAll();
      } else {
        showToast(res.message || 'Review failed', 'error');
      }
    } catch (err) {
      showToast('Network error submitting review', 'error');
    }
  }

  // --- DETAILS & HISTORY MODAL ---
  async function openDetailsModal(id) {
    try {
      const res = await API.getRequisitionById(id);
      if (!res.success) return showToast('Could not load requisition details', 'error');

      const req = res.data;
      const statusMeta = getStatusMeta(req.status);
      const historyItems = (req.history || []).map(item => `
        <div class="timeline-item">
          <div class="timeline-top">
            <span>${escapeHtml(item.action)} &rarr; ${escapeHtml(item.status)}</span>
            <span class="timeline-meta">${new Date(item.timestamp).toLocaleString()}</span>
          </div>
          <div style="color: var(--neutral-700);">${escapeHtml(item.note || '')}</div>
          <div class="timeline-meta" style="margin-top: 0.2rem;">Actor: ${escapeHtml(item.by)}</div>
        </div>
      `).join('');

      reqDetailsBody.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1rem;">
          <div>
            <div style="font-size: 0.8rem; font-weight: 700; color: var(--primary);">${escapeHtml(req.id)}</div>
            <h2 style="font-size: 1.4rem; font-weight: 800; color: var(--neutral-900);">${escapeHtml(req.title)}</h2>
            <div style="font-size: 0.9rem; color: var(--neutral-500);">${escapeHtml(req.department)} &bull; Priority: ${escapeHtml(req.priority || 'Normal')}</div>
          </div>
          <span class="status-badge ${statusMeta.badge}">
            <span class="status-dot ${statusMeta.dot}"></span>
            ${escapeHtml(statusMeta.label)}
          </span>
        </div>

        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; margin-bottom: 1.25rem; background: var(--neutral-100); padding: 1rem; border-radius: var(--radius-md);">
          <div><span style="color: var(--neutral-500); font-size: 0.8rem;">Headcount:</span><div style="font-weight: 700;">${escapeHtml(req.headcount)} Position(s)</div></div>
          <div><span style="color: var(--neutral-500); font-size: 0.8rem;">Budget Range:</span><div style="font-weight: 700;">${escapeHtml(req.budget_range)}</div></div>
          <div><span style="color: var(--neutral-500); font-size: 0.8rem;">Hiring Manager:</span><div style="font-weight: 700;">${escapeHtml(req.requested_by)}</div></div>
          <div><span style="color: var(--neutral-500); font-size: 0.8rem;">HR Reviewer:</span><div style="font-weight: 700;">${escapeHtml(req.reviewed_by || 'Pending Review')}</div></div>
        </div>

        <div style="margin-bottom: 1.25rem;">
          <h4 style="font-size: 0.9rem; font-weight: 700; color: var(--neutral-700); margin-bottom: 0.4rem;">Business Justification</h4>
          <div style="background: #ffffff; border: 1px solid var(--neutral-200); border-radius: var(--radius-md); padding: 1rem; font-size: 0.875rem; line-height: 1.55;">
            ${escapeHtml(req.justification)}
          </div>
        </div>

        ${req.rejection_reason ? `
          <div class="feedback-callout feedback-rejected">
            <strong>Rejection Reason:</strong> ${escapeHtml(req.rejection_reason)}
          </div>
        ` : ''}

        ${req.review_notes && !req.rejection_reason ? `
          <div class="feedback-callout ${req.status === 'Approved' ? 'feedback-approved' : 'feedback-changes'}">
            <strong>HR Review Notes:</strong> ${escapeHtml(req.review_notes)}
          </div>
        ` : ''}

        <div>
          <h4 style="font-size: 0.9rem; font-weight: 700; color: var(--neutral-700); margin-bottom: 0.4rem;">Workflow Audit History</h4>
          <div class="timeline-list">${historyItems || '<p style="color:var(--neutral-500); font-size:0.85rem;">No workflow events recorded.</p>'}</div>
        </div>
      `;

      openModal(reqDetailsModal);
    } catch (err) {
      showToast('Error loading details', 'error');
    }
  }

  async function confirmDelete(id, title) {
    if (!confirm(`Delete requisition "${title}" (${id})?`)) return;
    try {
      const res = await API.deleteRequisition(id);
      if (res.success) {
        showToast(res.message, 'success');
        refreshAll();
      } else {
        showToast(res.message || 'Cannot delete requisition', 'error');
      }
    } catch (err) {
      showToast('Error deleting requisition', 'error');
    }
  }

  function openModal(modal) {
    modal.classList.add('active');
  }

  function closeModal(modal) {
    modal.classList.remove('active');
  }

  function showToast(message, type = 'info') {
    const toastContainer = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span> <span>${escapeHtml(message)}</span>`;
    toastContainer.appendChild(toast);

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
