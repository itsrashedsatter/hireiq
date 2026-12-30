/**
 * F6 / F15 View helper: API calls for ranking, shortlisting and the talent pool.
 * Author: M M Tariqul Islam Siam (23101118)
 */
const MatchApi = (() => {
  async function call(url, { method = 'GET', body } = {}) {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    try {
      return await res.json();
    } catch (_) {
      return { success: false, message: `Server returned ${res.status}` };
    }
  }
  const qs = params => {
    const p = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== false) p.append(k, v); });
    const s = p.toString();
    return s ? `?${s}` : '';
  };
  const enc = encodeURIComponent;

  return {
    // F6: ranking & shortlisting
    rankingJobs: () => call('/api/rankings/jobs'),
    rank: (jobId, opts) => call(`/api/rankings/${enc(jobId)}${qs(opts)}`),
    saveRule: (jobId, rule) => call(`/api/rankings/${enc(jobId)}/rule`, { method: 'PUT', body: rule }),
    autoShortlist: (jobId, body) => call(`/api/rankings/${enc(jobId)}/auto-shortlist`, { method: 'POST', body }),
    bulk: (jobId, body) => call(`/api/rankings/${enc(jobId)}/bulk`, { method: 'POST', body }),

    // F15: talent pool
    pool: filters => call(`/api/talent-pool${qs(filters)}`),
    addToPool: (candidate_id, note) => call('/api/talent-pool', { method: 'POST', body: { candidate_id, note } }),
    removeFromPool: (id, body) => call(`/api/talent-pool/${enc(id)}/remove`, { method: 'POST', body }),
    syncPool: () => call('/api/talent-pool/sync', { method: 'POST' }),
    rematch: (jobId, body) => call(`/api/talent-pool/match/${enc(jobId)}`, { method: 'POST', body }),
    invite: (jobId, candidate_id) => call(`/api/talent-pool/match/${enc(jobId)}/invite`, { method: 'POST', body: { candidate_id } }),
    dismiss: (jobId, candidate_id, reason) => call(`/api/talent-pool/match/${enc(jobId)}/dismiss`, { method: 'POST', body: { candidate_id, reason } }),
    opportunities: min_score => call(`/api/talent-pool/opportunities${qs({ min_score })}`),

    // Shared
    candidates: params => call(`/api/candidates${qs(params)}`)
  };
})();
