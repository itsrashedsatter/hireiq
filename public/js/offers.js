document.addEventListener('DOMContentLoaded', () => {
  let activeRole = 'recruiter'; // 'recruiter' or 'hr'
  const filters = {
    search: '',
    status: 'All'
  };
  let eligibleApps = [];

  // DOM Elements
  const roleRecruiter = document.getElementById('roleRecruiter');
  const roleHR = document.getElementById('roleHR');
  const btnOpenDraftModal = document.getElementById('btnOpenDraftModal');

  const metricTotalOffers = document.getElementById('metricTotalOffers');
  const metricPendingOffers = document.getElementById('metricPendingOffers');
  const metricApprovedOffers = document.getElementById('metricApprovedOffers');
  const metricAcceptedOffers = document.getElementById('metricAcceptedOffers');
  const metricClosedOffers = document.getElementById('metricClosedOffers');

  const offerSearchInput = document.getElementById('offerSearchInput');
  const offerStatusFilter = document.getElementById('offerStatusFilter');
  const offersGrid = document.getElementById('offersGrid');

  // Draft Modal
  const draftOfferModal = document.getElementById('draftOfferModal');
  const btnCloseDraftModal = document.getElementById('btnCloseDraftModal');
  const btnCancelDraft = document.getElementById('btnCancelDraft');
  const draftOfferForm = document.getElementById('draftOfferForm');
  const offerAppSelect = document.getElementById('offerAppSelect');
  const offerRole = document.getElementById('offerRole');
  const offerSalary = document.getElementById('offerSalary');
  const offerStartDate = document.getElementById('offerStartDate');
  const offerExpiryDate = document.getElementById('offerExpiryDate');
  const offerCreatedBy = document.getElementById('offerCreatedBy');

  // Reject Modal
  const rejectOfferModal = document.getElementById('rejectOfferModal');
  const btnCloseRejectModal = document.getElementById('btnCloseRejectModal');
  const btnCancelReject = document.getElementById('btnCancelReject');
  const rejectOfferForm = document.getElementById('rejectOfferForm');
  const rejectOfferId = document.getElementById('rejectOfferId');
  const rejectReasonInput = document.getElementById('rejectReasonInput');

  init();

  async function init() {
    bindEvents();
    await refreshAll();
  }

  function bindEvents() {
    roleRecruiter.addEventListener('click', () => switchRole('recruiter'));
    roleHR.addEventListener('click', () => switchRole('hr'));

    let timer;
    offerSearchInput.addEventListener('input', (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        filters.search = e.target.value;
        loadOffers();
      }, 220);
    });

    offerStatusFilter.addEventListener('change', (e) => {
      filters.status = e.target.value;
      loadOffers();
    });

    btnOpenDraftModal.addEventListener('click', openDraftModal);
    btnCloseDraftModal.addEventListener('click', () => draftOfferModal.classList.remove('active'));
    btnCancelDraft.addEventListener('click', () => draftOfferModal.classList.remove('active'));
    draftOfferModal.addEventListener('click', (e) => {
      if (e.target === draftOfferModal) draftOfferModal.classList.remove('active');
    });

    offerAppSelect.addEventListener('change', () => {
      const app = eligibleApps.find(a => a.id === offerAppSelect.value);
      if (app) {
        offerRole.value = app.job_title || '';
        if (app.salary_range && !offerSalary.value) {
          offerSalary.value = app.salary_range;
        }
      }
    });

    draftOfferForm.addEventListener('submit', handleDraftSubmit);

    btnCloseRejectModal.addEventListener('click', () => rejectOfferModal.classList.remove('active'));
    btnCancelReject.addEventListener('click', () => rejectOfferModal.classList.remove('active'));
    rejectOfferModal.addEventListener('click', (e) => {
      if (e.target === rejectOfferModal) rejectOfferModal.classList.remove('active');
    });

    rejectOfferForm.addEventListener('submit', handleRejectSubmit);
  }

  function switchRole(role) {
    activeRole = role;
    if (role === 'recruiter') {
      roleRecruiter.classList.add('active');
      roleHR.classList.remove('active');
      btnOpenDraftModal.style.display = 'inline-flex';
    } else {
      roleHR.classList.add('active');
      roleRecruiter.classList.remove('active');
      btnOpenDraftModal.style.display = 'none';
    }
    loadOffers();
  }

  async function refreshAll() {
    await Promise.all([loadMetrics(), loadEligibleApplications(), loadOffers()]);
  }

  async function loadMetrics() {
    try {
      const res = await fetch('/api/offers/metrics');
      const json = await res.json();
      if (json.success) {
        const m = json.data;
        metricTotalOffers.textContent = m.total;
        metricPendingOffers.textContent = m.pending_approval;
        metricApprovedOffers.textContent = m.approved;
        metricAcceptedOffers.textContent = m.accepted;
        metricClosedOffers.textContent = m.declined + m.rejected + m.expired;
      }
    } catch (err) {
      console.error('Error loading offer metrics:', err);
    }
  }

  async function loadEligibleApplications() {
    try {
      const res = await fetch('/api/offers/eligible-applications');
      const json = await res.json();
      if (json.success) {
        eligibleApps = json.data;
        offerAppSelect.innerHTML = '<option value="">-- Select an application in Offer stage --</option>';
        eligibleApps.forEach(app => {
          const opt = document.createElement('option');
          opt.value = app.id;
          opt.disabled = app.has_active_offer;
          opt.textContent = `[${app.id}] ${app.candidate_name} — ${app.job_title}${app.has_active_offer ? ` (Has active offer ${app.active_offer_id})` : ' (Ready)'}`;
          offerAppSelect.appendChild(opt);
        });
      }
    } catch (err) {
      console.error('Error loading eligible applications:', err);
    }
  }

  async function loadOffers() {
    try {
      offersGrid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:2rem;">Loading offer letters...</div>';
      const params = new URLSearchParams();
      if (filters.search.trim()) params.append('search', filters.search.trim());
      if (filters.status !== 'All') params.append('status', filters.status);

      const res = await fetch(`/api/offers?${params.toString()}`);
      const json = await res.json();

      if (!json.success || json.data.length === 0) {
        offersGrid.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">📄</div>
            <h3 class="empty-title">No Offer Letters Found</h3>
            <p class="empty-text">Adjust filters or switch to Recruiter View to draft a new offer for an Offer-stage candidate.</p>
          </div>
        `;
        return;
      }

      offersGrid.innerHTML = '';
      json.data.forEach(offer => offersGrid.appendChild(renderOfferCard(offer)));
    } catch (err) {
      console.error('Error loading offers:', err);
      offersGrid.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:var(--danger);">Failed to load offers.</div>';
    }
  }

  function renderOfferCard(offer) {
    const card = document.createElement('div');
    card.className = 'posting-card';

    const statusKey = offer.status.toLowerCase().replace(/\s+/g, '-');
    const styleMap = {
      'pending-approval': { badge: 'status-pending', dot: 'dot-pending' },
      approved: { badge: 'status-approved', dot: 'dot-approved' },
      accepted: { badge: 'status-accepted', dot: 'dot-accepted' },
      declined: { badge: 'status-declined', dot: 'dot-declined' },
      rejected: { badge: 'status-rejected', dot: 'dot-rejected' },
      expired: { badge: 'status-expired', dot: 'dot-expired' }
    };
    const st = styleMap[statusKey] || styleMap.expired;

    const responseUrl = offer.secure_token
      ? `${window.location.origin}/offer-response.html?token=${encodeURIComponent(offer.secure_token)}`
      : null;

    let extraCallout = '';
    if (offer.status === 'Rejected' && offer.rejection_reason) {
      extraCallout = `<div class="callout-box callout-danger"><strong>HR Rejection Reason:</strong> ${escapeHtml(offer.rejection_reason)}</div>`;
    } else if (offer.status === 'Accepted') {
      extraCallout = `<div class="callout-box callout-success">🎉 Accepted on ${formatDateTime(offer.responded_at)} &bull; Application stage: <strong>${escapeHtml(offer.application_status)}</strong></div>`;
    } else if (offer.status === 'Declined') {
      extraCallout = `<div class="callout-box callout-danger">Declined by candidate on ${formatDateTime(offer.responded_at)} &bull; Application stage: <strong>${escapeHtml(offer.application_status)}</strong></div>`;
    } else if (offer.status === 'Approved' && responseUrl) {
      extraCallout = `<div class="callout-box callout-info">📨 Approved by <strong>${escapeHtml(offer.approved_by)}</strong> &bull; Awaiting candidate response via secure link.</div>`;
    } else if (offer.status === 'Expired') {
      extraCallout = `<div class="callout-box callout-danger">⏰ Offer expired on ${escapeHtml(offer.expiry_date)} without candidate response.</div>`;
    }

    card.innerHTML = `
      <div class="card-top">
        <div>
          <div style="font-size: 0.74rem; font-weight: 700; color: var(--primary);">${escapeHtml(offer.id)} &bull; ${escapeHtml(offer.application_id)}</div>
          <h3 class="card-title">${escapeHtml(offer.role)}</h3>
          <div style="font-size: 0.84rem; color: var(--neutral-600); margin-top: 0.15rem;">
            👤 <strong>${escapeHtml(offer.candidate_name)}</strong> (${escapeHtml(offer.candidate_email)})
          </div>
        </div>
        <span class="status-badge ${st.badge}">
          <span class="status-dot ${st.dot}"></span> ${escapeHtml(offer.status)}
        </span>
      </div>

      <div class="card-meta-chips">
        <span class="meta-chip">🏢 ${escapeHtml(offer.department)}</span>
        <span class="meta-chip">📍 ${escapeHtml(offer.location)}</span>
        <span class="meta-chip">📋 App Stage: ${escapeHtml(offer.application_status)}</span>
      </div>

      <div class="terms-box">
        <div><div class="terms-label">Compensation</div><div class="terms-val">${escapeHtml(offer.salary)}</div></div>
        <div><div class="terms-label">Start Date</div><div class="terms-val">${escapeHtml(offer.start_date)}</div></div>
        <div><div class="terms-label">Offer Expiry</div><div class="terms-val">${escapeHtml(offer.expiry_date)}</div></div>
        <div><div class="terms-label">Drafted By</div><div class="terms-val">${escapeHtml(offer.created_by)}</div></div>
      </div>

      ${extraCallout}

      <div class="card-actions" style="flex-wrap: wrap;">
        <a href="/api/offers/${encodeURIComponent(offer.id)}/pdf" class="btn-card btn-card-primary" style="text-decoration:none;">📥 Download PDF</a>

        ${activeRole === 'hr' && offer.status === 'Pending Approval'
          ? `<button type="button" class="btn-card btn-approve btn-hr-approve">✅ Approve &amp; Send</button>
             <button type="button" class="btn-card btn-card-danger btn-hr-reject">✖️ Reject</button>`
          : ''}

        ${responseUrl
          ? `<a href="${responseUrl}" target="_blank" class="btn-card" style="text-decoration:none;">🔗 Candidate Link</a>
             <button type="button" class="btn-card btn-copy-link" data-url="${escapeHtml(responseUrl)}">📋 Copy</button>`
          : ''}
      </div>
    `;

    const approveBtn = card.querySelector('.btn-hr-approve');
    if (approveBtn) {
      approveBtn.addEventListener('click', () => handleApproveOffer(offer));
    }

    const rejectBtn = card.querySelector('.btn-hr-reject');
    if (rejectBtn) {
      rejectBtn.addEventListener('click', () => openRejectModal(offer.id));
    }

    const copyBtn = card.querySelector('.btn-copy-link');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(copyBtn.dataset.url);
          showToast('Secure candidate response link copied to clipboard!', 'success');
        } catch (err) {
          showToast('Response link: ' + copyBtn.dataset.url, 'info');
        }
      });
    }

    return card;
  }

  async function openDraftModal() {
    draftOfferForm.reset();
    offerCreatedBy.value = 'Rashed Satter';

    // Default start date +30 days, expiry +14 days
    const start = new Date();
    start.setDate(start.getDate() + 30);
    offerStartDate.value = start.toISOString().split('T')[0];

    const exp = new Date();
    exp.setDate(exp.getDate() + 14);
    offerExpiryDate.value = exp.toISOString().split('T')[0];

    await loadEligibleApplications();
    draftOfferModal.classList.add('active');
  }

  async function handleDraftSubmit(e) {
    e.preventDefault();
    const payload = {
      application_id: offerAppSelect.value,
      role: offerRole.value.trim(),
      salary: offerSalary.value.trim(),
      start_date: offerStartDate.value,
      expiry_date: offerExpiryDate.value,
      created_by: offerCreatedBy.value.trim() || 'Rashed Satter'
    };

    try {
      const res = await fetch('/api/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.message || 'Could not draft offer', 'error');
        return;
      }

      showToast(json.message, 'success');
      draftOfferModal.classList.remove('active');
      await refreshAll();
    } catch (err) {
      showToast('Network error drafting offer', 'error');
    }
  }

  async function handleApproveOffer(offer) {
    if (!confirm(`Approve offer ${offer.id} for ${offer.candidate_name} (${offer.salary})? This logs OFFER_APPROVAL in Audit Trail and queues the candidate offer email.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/offers/${encodeURIComponent(offer.id)}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          approved_by: 'Elena Rostova',
          actor_role: 'HR Manager',
          actor_id: 'USR-102'
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.message || 'Approval failed', 'error');
        return;
      }

      showToast(`${json.message} (Audit ${json.audit_log.id})`, 'success');
      await refreshAll();
    } catch (err) {
      showToast('Network error approving offer', 'error');
    }
  }

  function openRejectModal(id) {
    rejectOfferId.value = id;
    rejectReasonInput.value = '';
    rejectOfferModal.classList.add('active');
  }

  async function handleRejectSubmit(e) {
    e.preventDefault();
    const id = rejectOfferId.value;
    const reason = rejectReasonInput.value.trim();
    if (!reason) {
      showToast('Rejection reason is mandatory', 'error');
      return;
    }

    try {
      const res = await fetch(`/api/offers/${encodeURIComponent(id)}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          approved_by: 'Elena Rostova',
          actor_role: 'HR Manager',
          actor_id: 'USR-102',
          rejection_reason: reason
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.message || 'Rejection failed', 'error');
        return;
      }

      showToast(`Offer ${id} rejected and recorded in Audit Trail (${json.audit_log.id})`, 'info');
      rejectOfferModal.classList.remove('active');
      await refreshAll();
    } catch (err) {
      showToast('Network error rejecting offer', 'error');
    }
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
    }, 4000);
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
