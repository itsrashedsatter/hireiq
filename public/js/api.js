const API = {
  // Postings
  async getPostings(filters = {}) {
    const params = new URLSearchParams();
    if (filters.search) params.append('search', filters.search);
    if (filters.status && filters.status !== 'All') params.append('status', filters.status);
    if (filters.department && filters.department !== 'All') params.append('department', filters.department);
    if (filters.experience_level && filters.experience_level !== 'All') params.append('experience_level', filters.experience_level);
    if (filters.source && filters.source !== 'All') params.append('source', filters.source);

    const res = await fetch(`/api/job-postings?${params.toString()}`);
    return await res.json();
  },

  async getMetrics() {
    const res = await fetch('/api/job-postings/metrics');
    return await res.json();
  },

  async getPostingById(id) {
    const res = await fetch(`/api/job-postings/${id}`);
    return await res.json();
  },

  async createPosting(data) {
    const res = await fetch('/api/job-postings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return await res.json();
  },

  async updatePosting(id, data) {
    const res = await fetch(`/api/job-postings/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return await res.json();
  },

  async updateStatus(id, status) {
    const res = await fetch(`/api/job-postings/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    return await res.json();
  },

  async deletePosting(id) {
    const res = await fetch(`/api/job-postings/${id}`, {
      method: 'DELETE'
    });
    return await res.json();
  },

  // Requisitions (F1)
  async getRequisitions(filters = {}) {
    const params = new URLSearchParams();
    if (filters.search) params.append('search', filters.search);
    if (filters.status && filters.status !== 'All') params.append('status', filters.status);
    if (filters.department && filters.department !== 'All') params.append('department', filters.department);
    if (filters.priority && filters.priority !== 'All') params.append('priority', filters.priority);

    const res = await fetch(`/api/requisitions?${params.toString()}`);
    return await res.json();
  },

  async getRequisitionMetrics() {
    const res = await fetch('/api/requisitions/metrics');
    return await res.json();
  },

  async getApprovedRequisitions() {
    const res = await fetch('/api/requisitions/approved');
    return await res.json();
  },

  async getRequisitionById(id) {
    const res = await fetch(`/api/requisitions/${id}`);
    return await res.json();
  },

  async createRequisition(data) {
    const res = await fetch('/api/requisitions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return await res.json();
  },

  async updateRequisition(id, data) {
    const res = await fetch(`/api/requisitions/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return await res.json();
  },

  async reviewRequisition(id, payload) {
    const res = await fetch(`/api/requisitions/${id}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  },

  async deleteRequisition(id) {
    const res = await fetch(`/api/requisitions/${id}`, {
      method: 'DELETE'
    });
    return await res.json();
  },

  // AI Job-Match Scoring & Skill Gap Analysis (F5)
  async getJobMatches(filters = {}) {
    const params = new URLSearchParams();
    if (filters.job_posting_id && filters.job_posting_id !== 'All') {
      params.append('job_posting_id', filters.job_posting_id);
    }
    if (filters.min_score !== undefined && filters.min_score !== '') {
      params.append('min_score', filters.min_score);
    }
    if (filters.search) {
      params.append('search', filters.search);
    }
    const res = await fetch(`/api/job-matches?${params.toString()}`);
    return await res.json();
  },

  async getJobMatchMetrics() {
    const res = await fetch('/api/job-matches/metrics');
    return await res.json();
  },

  async getMatchCandidates(jobPostingId = 'All') {
    const params = new URLSearchParams();
    if (jobPostingId && jobPostingId !== 'All') {
      params.append('job_posting_id', jobPostingId);
    }
    const res = await fetch(`/api/job-matches/candidates?${params.toString()}`);
    return await res.json();
  },

  async getJobMatchById(id) {
    const res = await fetch(`/api/job-matches/${id}`);
    return await res.json();
  },

  async evaluateMatch(payload) {
    const res = await fetch('/api/job-matches/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  },

  async evaluateAllForJob(jobId) {
    const res = await fetch(`/api/job-matches/evaluate-job/${encodeURIComponent(jobId)}`, {
      method: 'POST'
    });
    return await res.json();
  },

  async deleteJobMatch(id) {
    const res = await fetch(`/api/job-matches/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    return await res.json();
  },

  // Source Effectiveness & Cost-per-Hire Tracking (F19)
  async getSourceReport(filters = {}) {
    const params = new URLSearchParams();
    if (filters.start_date) params.append('start_date', filters.start_date);
    if (filters.end_date) params.append('end_date', filters.end_date);
    if (filters.department && filters.department !== 'All') params.append('department', filters.department);
    const res = await fetch(`/api/source-roi?${params.toString()}`);
    return await res.json();
  },

  async createSourceCost(payload) {
    const res = await fetch('/api/source-roi/costs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  },

  async updateSourceCost(id, payload) {
    const res = await fetch(`/api/source-roi/costs/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  },

  async deleteSourceCost(id) {
    const res = await fetch(`/api/source-roi/costs/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    return await res.json();
  },

  // Recruitment Analytics & Reports (F18)
  async getAnalyticsReports(filters = {}) {
    const params = new URLSearchParams();
    if (filters.start_date) params.append('start_date', filters.start_date);
    if (filters.end_date) params.append('end_date', filters.end_date);
    if (filters.department && filters.department !== 'All') params.append('department', filters.department);
    const res = await fetch(`/api/analytics/reports?${params.toString()}`);
    return await res.json();
  }
};
