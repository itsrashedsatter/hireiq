/**
 * F6: Candidate Ranking & Auto-Shortlisting — page script (View).
 * Author: M M Tariqul Islam Siam (23101118)
 */
document.addEventListener('DOMContentLoaded', () => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const state = { jobId: null, data: null, selected: new Set(), preview: null };

  const level = score => (score >= 75 ? 'high' : score >= 50 ? 'mid' : 'low');
  const fmtDate = iso => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  /* ----------------------------- jobs ----------------------------- */

  async function loadJobs() {
    const res = await MatchApi.rankingJobs();
    if (!res.success) return toast(res.message, 'error');
    const fromHash = decodeURIComponent(location.hash.slice(1));
    $('jobSelect').innerHTML = res.data.map(j =>
      `<option value="${esc(j.id)}">${esc(j.id)} · ${esc(j.title)} (${j.open_applicants} open, ${esc(j.status)})</option>`).join('');
    const pick = res.data.find(j => j.id === fromHash) || res.data[0];
    if (!pick) {
      $('rankContainer').innerHTML = emptyState('📭', 'No job postings yet', 'Create a job posting (F2) to rank applicants.');
      return;
    }
    $('jobSelect').value = pick.id;
    selectJob(pick.id);
  }

  function selectJob(id) {
    state.jobId = id;
    state.selected.clear();
    history.replaceState(null, '', `#${id}`);
    load();
  }

  /* ---------------------------- ranking ---------------------------- */

  async function load({ rescore = false } = {}) {
    $('rankContainer').innerHTML = '<div class="empty-state"><div class="empty-icon">⏳</div><p class="empty-text">Scoring applicants with the F5 engine…</p></div>';
    const res = await MatchApi.rank(state.jobId, { blind: $('blindCheck').checked, include_closed: $('closedCheck').checked, rescore });
    if (!res.success) {
      $('rankContainer').innerHTML = emptyState('⚠️', 'Could not rank this job', res.message);
      return;
    }
    state.data = res.data;
    // Forget selections that are no longer on the list
    const ids = new Set(res.data.ranked.map(r => r.application_id));
    [...state.selected].forEach(id => { if (!ids.has(id)) state.selected.delete(id); });
    showRule(res.data.rule);
    render();
    if (rescore) toast('Scores recalculated', 'success');
  }

  function showRule(rule) {
    $('thresholdRange').value = rule.threshold;
    $('thresholdValue').textContent = rule.threshold;
    $('maxInput').value = rule.max_shortlist ?? '';
    $('notifyCheck').checked = Boolean(rule.notify_candidates);
    $('ruleNote').textContent = rule.is_default
      ? 'Using the default rule (threshold 70, no limit). Save it to keep your own settings for this job.'
      : `Rule saved by ${rule.updated_by} on ${fmtDate(rule.updated_at)}.`;
  }

  function render() {
    const d = state.data;
    const threshold = Number($('thresholdRange').value);
    $('mRanked').textContent = d.stats.ranked;
    $('mAverage').textContent = d.stats.average_score;
    $('mAbove').textContent = d.ranked.filter(r => r.score >= threshold).length;
    $('mShort').textContent = d.stats.shortlisted;

    $('warnings').innerHTML = d.warnings.map(w => `<div class="notice" style="margin-bottom:0.75rem">${esc(w)}</div>`).join('');

    if (!d.ranked.length) {
      $('rankContainer').innerHTML = emptyState('📭', 'No applicants to rank', 'Applications for this job appear here once resumes are uploaded for it (F4) or candidates are added (F14).');
      updateBulk();
      return;
    }

    const rows = d.ranked.map(r => {
      const below = r.score < threshold;
      const shortlistChip = r.shortlisted
        ? `<span class="chip ${r.shortlist && r.shortlist.method === 'auto' ? 'chip-auto' : 'chip-manual'}" title="${esc(r.shortlist ? `By ${r.shortlist.by} on ${fmtDate(r.shortlist.at)}` : '')}">⭐ ${r.shortlist && r.shortlist.method === 'auto' ? 'Auto' : 'Manual'}</span>`
        : '';
      const review = r.needs_review ? `<span class="chip chip-review" title="${esc(r.warnings.join('; '))}">Needs review</span>` : '';
      const nameCell = r.blind
        ? `<span class="cand-name">${esc(r.candidate_name)}</span>`
        : `<a class="cand-name" href="/candidates.html#${esc(r.candidate_id)}">${esc(r.candidate_name)}</a>`;
      return `
        <tr class="${r.rank === 1 ? 'rank-1' : ''} ${below ? 'is-below' : ''} ${r.is_open ? '' : 'is-closed'}">
          <td><input type="checkbox" data-select="${esc(r.application_id)}" ${state.selected.has(r.application_id) ? 'checked' : ''} ${r.is_open ? '' : 'disabled'} aria-label="Select ${esc(r.candidate_name)}"></td>
          <td><span class="rank-num">${r.rank}</span></td>
          <td>
            ${nameCell}
            <span class="cand-sub">${esc(r.headline || '')}</span>
            <span class="cand-sub">${r.experience_years} yrs · ${esc(r.education_level || 'Education not found')} · applied ${fmtDate(r.applied_at)}</span>
          </td>
          <td class="score-cell">
            <div class="score-top"><span class="score-big ${level(r.score)}">${r.score}</span><span class="cand-sub">/ 100</span></div>
            <div class="score-bar" title="Threshold ${threshold}">
              <div class="score-fill ${level(r.score)}" style="width:${Math.min(100, r.score)}%"></div>
              <div class="score-mark" style="left:${threshold}%"></div>
            </div>
            <div class="breakdown">
              <span>Skills ${r.breakdown.weighted_skill_score}</span><span>Text ${r.breakdown.tfidf_similarity}</span>
              <span>Experience ${r.breakdown.experience_score}</span><span>Education ${r.breakdown.education_score}</span>
            </div>
          </td>
          <td>
            <div class="tag-list">
              ${r.matched_skills.map(s => `<span class="skill-tag skill-hit" title="Weight ${s.weight}">✓ ${esc(s.skill_name)}</span>`).join('')}
              ${r.missing_skills.map(s => `<span class="skill-tag skill-miss" title="Weight ${s.weight}">✗ ${esc(s.skill_name)}</span>`).join('')}
            </div>
          </td>
          <td>
            <div class="tag-list">
              <span class="stage-pill stage-${esc(r.stage.toLowerCase())}">${esc(r.stage)}</span>
              ${shortlistChip}${review}
            </div>
          </td>
        </tr>`;
    }).join('');

    const openIds = d.ranked.filter(r => r.is_open).map(r => r.application_id);
    const allChecked = openIds.length && openIds.every(id => state.selected.has(id));
    $('rankContainer').innerHTML = `
      <div class="rank-table-wrap">
        <table class="rank-table">
          <thead><tr>
            <th><input type="checkbox" id="selectAll" ${allChecked ? 'checked' : ''} aria-label="Select all open applicants"></th>
            <th>Rank</th><th>Candidate</th><th>Match score</th><th>Required skills (green = has it)</th><th>Stage</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;

    $('rankContainer').querySelectorAll('[data-select]').forEach(cb => cb.addEventListener('change', () => {
      cb.checked ? state.selected.add(cb.dataset.select) : state.selected.delete(cb.dataset.select);
      updateBulk();
    }));
    $('selectAll').addEventListener('change', e => {
      openIds.forEach(id => (e.target.checked ? state.selected.add(id) : state.selected.delete(id)));
      render();
    });
    updateBulk();
  }

  function updateBulk() {
    const n = state.selected.size;
    $('bulkBar').hidden = n === 0;
    $('bulkCount').textContent = `${n} selected`;
  }

  /* -------------------------- rule & preview -------------------------- */

  function ruleFromForm() {
    const max = $('maxInput').value.trim();
    return { threshold: Number($('thresholdRange').value), max_shortlist: max === '' ? null : Number(max), notify_candidates: $('notifyCheck').checked };
  }

  async function saveRule() {
    const res = await MatchApi.saveRule(state.jobId, ruleFromForm());
    if (!res.success) return toast(res.message, 'error');
    showRule(res.data);
    toast('Shortlist rule saved for this job', 'success');
  }

  async function preview() {
    const rule = ruleFromForm();
    const res = await MatchApi.autoShortlist(state.jobId, { preview: true, threshold: rule.threshold, max_shortlist: rule.max_shortlist });
    if (!res.success) return toast(res.message, 'error');
    state.preview = res.data;
    const p = res.data;
    const list = (items, extra = () => '') => items.length
      ? `<ul class="preview-list">${items.map(i => `<li><span>#${i.rank} ${esc(nameFor(i))}${extra(i)}</span><span class="num">${i.score}</span></li>`).join('')}</ul>`
      : '<p class="rule-note">None</p>';
    $('previewBody').innerHTML = `
      <p class="notice notice-info" style="margin-bottom:1rem">Threshold <strong>${p.threshold}</strong> · ${p.max_shortlist ? `at most <strong>${p.max_shortlist}</strong> shortlisted (${p.already_shortlisted} already)` : 'no limit'}. Only applicants still in <strong>Applied</strong> are considered; shortlisting moves them to <strong>Screening</strong>.</p>
      <div class="preview-group"><h4>⭐ Will be shortlisted (${p.shortlisted.length})</h4>${list(p.shortlisted)}</div>
      ${p.skipped.over_limit.length ? `<div class="preview-group"><h4>Above the threshold but over the limit (${p.skipped.over_limit.length})</h4>${list(p.skipped.over_limit)}</div>` : ''}
      ${p.skipped.needs_review.length ? `<div class="preview-group"><h4>Above the threshold but need a human look first (${p.skipped.needs_review.length})</h4>${list(p.skipped.needs_review, i => ` — ${esc(i.warnings.join(', '))}`)}</div>` : ''}
      <div class="preview-group"><h4>Below the threshold (${p.skipped.below_threshold.length})</h4>${list(p.skipped.below_threshold)}</div>
      ${$('notifyCheck').checked ? '<p class="rule-note">✉️ Each shortlisted candidate will get the F13 "shortlisted" email.</p>' : ''}`;
    $('btnConfirm').disabled = p.shortlisted.length === 0;
    $('btnConfirm').textContent = p.shortlisted.length ? `Shortlist ${p.shortlisted.length} applicant${p.shortlisted.length === 1 ? '' : 's'}` : 'Nobody to shortlist';
    $('previewModal').classList.add('active');
  }

  function nameFor(item) {
    if (!$('blindCheck').checked) return item.candidate_name;
    const row = state.data.ranked.find(r => r.application_id === item.application_id);
    return row ? row.candidate_name : 'Candidate';
  }

  async function confirmShortlist() {
    const rule = ruleFromForm();
    $('btnConfirm').disabled = true;
    const res = await MatchApi.autoShortlist(state.jobId, { threshold: rule.threshold, max_shortlist: rule.max_shortlist, notify: rule.notify_candidates });
    closePreview();
    if (!res.success) return toast(res.message, 'error');
    toast(res.message, 'success');
    load();
  }

  function closePreview() {
    $('previewModal').classList.remove('active');
  }

  /* ------------------------------ bulk ------------------------------ */

  async function bulk(action) {
    const ids = [...state.selected];
    if (!ids.length) return;
    const res = await MatchApi.bulk(state.jobId, {
      application_ids: ids,
      action,
      reason: $('bulkReason').value.trim() || undefined,
      notify: $('bulkNotify').checked
    });
    if (!res.success) return toast(res.message, 'error');
    const skipped = res.data.skipped.length ? ` (${res.data.skipped.map(s => s.reason).filter((v, i, a) => a.indexOf(v) === i).join('; ')})` : '';
    toast(res.message + skipped, res.data.updated.length ? 'success' : 'warning');
    state.selected.clear();
    $('bulkReason').value = '';
    load();
  }

  /* ------------------------------ misc ------------------------------ */

  function emptyState(icon, title, text) {
    return `<div class="empty-state"><div class="empty-icon">${icon}</div><h3 class="empty-title">${esc(title)}</h3><p class="empty-text">${esc(text)}</p></div>`;
  }

  function toast(message, type = 'info') {
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<span>${icons[type] || 'ℹ️'}</span> <span>${esc(message)}</span>`;
    $('toastContainer').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.3s ease'; setTimeout(() => el.remove(), 300); }, 3500);
  }

  $('jobSelect').addEventListener('change', e => selectJob(e.target.value));
  $('thresholdRange').addEventListener('input', e => {
    $('thresholdValue').textContent = e.target.value;
    if (state.data) render();
  });
  $('btnSaveRule').addEventListener('click', saveRule);
  $('btnPreview').addEventListener('click', preview);
  $('btnConfirm').addEventListener('click', confirmShortlist);
  $('btnClosePreview').addEventListener('click', closePreview);
  $('btnCancelPreview').addEventListener('click', closePreview);
  $('previewModal').addEventListener('click', e => { if (e.target.id === 'previewModal') closePreview(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePreview(); });
  $('blindCheck').addEventListener('change', () => load());
  $('closedCheck').addEventListener('change', () => load());
  $('btnRescore').addEventListener('click', () => load({ rescore: true }));
  $('btnBulkShortlist').addEventListener('click', () => bulk('shortlist'));
  $('btnBulkReject').addEventListener('click', () => bulk('reject'));
  $('btnBulkClear').addEventListener('click', () => { state.selected.clear(); render(); });
  window.addEventListener('hashchange', () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && id !== state.jobId && [...$('jobSelect').options].some(o => o.value === id)) {
      $('jobSelect').value = id;
      selectJob(id);
    }
  });

  loadJobs();
});
