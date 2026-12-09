// F14: Candidate Profile, Search & History — frontend API service
// Author: M M Tariqul Islam Siam (23101118)
const CandidateAPI = {
  async request(url, options = {}) {
    const res = await fetch(url, options);
    return await res.json();
  },

  json(method, data) {
    return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) };
  },

  search(filters = {}) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value === undefined || value === null || value === '' || value === 'All') continue;
      params.append(key, Array.isArray(value) ? value.join(',') : value);
    }
    return this.request(`/api/candidates?${params.toString()}`);
  },

  getMetrics() {
    return this.request('/api/candidates/metrics');
  },

  getProfile(id) {
    return this.request(`/api/candidates/${encodeURIComponent(id)}`);
  },

  updateProfile(id, data) {
    return this.request(`/api/candidates/${encodeURIComponent(id)}`, this.json('PUT', data));
  },

  unlockFields(id, fields) {
    return this.request(`/api/candidates/${encodeURIComponent(id)}/unlock`, this.json('POST', { fields }));
  },

  getTimeline(id, type) {
    const q = type && type !== 'All' ? `?type=${encodeURIComponent(type)}` : '';
    return this.request(`/api/candidates/${encodeURIComponent(id)}/timeline${q}`);
  },

  getDuplicates(id) {
    return this.request(`/api/candidates/${encodeURIComponent(id)}/duplicates`);
  },

  merge(targetId, sourceId) {
    return this.request(`/api/candidates/${encodeURIComponent(targetId)}/merge`, this.json('POST', { source_id: sourceId }));
  },

  addApplication(id, jobPostingId) {
    return this.request(`/api/candidates/${encodeURIComponent(id)}/applications`, this.json('POST', { job_posting_id: jobPostingId }));
  },

  updateStage(applicationId, stage, reason) {
    return this.request(`/api/applications/${encodeURIComponent(applicationId)}/stage`, this.json('PATCH', { stage, reason }));
  }
};
