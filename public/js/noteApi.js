// F16: Hiring Team Collaboration & Internal Notes — frontend API service
// (requests are tagged with the current team member by team.js)
// Author: M M Tariqul Islam Siam (23101118)
const NoteAPI = {
  async call(url, method = 'GET', data) {
    const options = { method };
    if (data !== undefined) {
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(data);
    }
    const res = await fetch(url, options);
    return await res.json();
  },

  list(candidateId, applicationId) {
    const q = applicationId && applicationId !== 'all' ? `?application_id=${encodeURIComponent(applicationId)}` : '';
    return this.call(`/api/candidates/${encodeURIComponent(candidateId)}/notes${q}`);
  },

  create(candidateId, data) {
    return this.call(`/api/candidates/${encodeURIComponent(candidateId)}/notes`, 'POST', data);
  },

  update(noteId, body) {
    return this.call(`/api/notes/${encodeURIComponent(noteId)}`, 'PUT', { body });
  },

  remove(noteId) {
    return this.call(`/api/notes/${encodeURIComponent(noteId)}`, 'DELETE');
  },

  pin(noteId, pinned) {
    return this.call(`/api/notes/${encodeURIComponent(noteId)}/pin`, 'PATCH', { pinned });
  },

  counts() {
    return this.call('/api/notes/counts');
  }
};
