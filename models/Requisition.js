const { readCollection, writeCollection } = require('../config/database');

const VALID_STATUSES = ['Pending', 'Approved', 'Changes Requested', 'Rejected'];

class Requisition {
  static getAll() {
    return readCollection('requisitions');
  }

  static getApproved() {
    return this.getAll().filter(r => r.status === 'Approved');
  }

  static getById(id) {
    return this.getAll().find(r => r.id === id) || null;
  }

  static findWithFilters({ search, status, department, priority } = {}) {
    let results = [...this.getAll()];

    if (status && status !== 'All') {
      results = results.filter(r => r.status.toLowerCase() === status.toLowerCase());
    }

    if (department && department !== 'All') {
      results = results.filter(r => r.department.toLowerCase() === department.toLowerCase());
    }

    if (priority && priority !== 'All') {
      results = results.filter(r => (r.priority || 'Normal').toLowerCase() === priority.toLowerCase());
    }

    if (search && search.trim() !== '') {
      const q = search.trim().toLowerCase();
      results = results.filter(r => {
        return (
          (r.id && r.id.toLowerCase().includes(q)) ||
          (r.title && r.title.toLowerCase().includes(q)) ||
          (r.department && r.department.toLowerCase().includes(q)) ||
          (r.requested_by && r.requested_by.toLowerCase().includes(q)) ||
          (r.justification && r.justification.toLowerCase().includes(q))
        );
      });
    }

    results.sort((a, b) => {
      const dateA = new Date(a.updated_at || a.created_at || a.approved_at || 0);
      const dateB = new Date(b.updated_at || b.created_at || b.approved_at || 0);
      return dateB - dateA;
    });

    return results;
  }

  static getSummaryMetrics() {
    const requisitions = this.getAll();
    const metrics = {
      total: requisitions.length,
      pending: 0,
      approved: 0,
      changes_requested: 0,
      rejected: 0,
      approved_headcount: 0
    };

    for (const r of requisitions) {
      if (r.status === 'Pending') metrics.pending++;
      else if (r.status === 'Approved') {
        metrics.approved++;
        metrics.approved_headcount += Number(r.headcount) || 1;
      } else if (r.status === 'Changes Requested') metrics.changes_requested++;
      else if (r.status === 'Rejected') metrics.rejected++;
    }

    return metrics;
  }

  static _generateNextId(requisitions) {
    let maxNum = 100;
    for (const r of requisitions) {
      const match = /^REQ-(\d+)$/i.exec(r.id || '');
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
    return `REQ-${maxNum + 1}`;
  }

  static create(data) {
    const requisitions = this.getAll();
    const newId = this._generateNextId(requisitions);
    const timestamp = new Date().toISOString();
    const requestedBy = (data.requested_by || 'Hiring Manager').trim();

    const newRequisition = {
      id: newId,
      title: data.title.trim(),
      department: data.department.trim(),
      headcount: Math.max(1, parseInt(data.headcount, 10) || 1),
      justification: data.justification.trim(),
      budget_range: data.budget_range.trim(),
      priority: data.priority || 'Normal',
      status: 'Pending',
      requested_by: requestedBy,
      reviewed_by: null,
      review_notes: null,
      rejection_reason: null,
      created_at: timestamp,
      updated_at: timestamp,
      approved_at: null,
      reviewed_at: null,
      history: [
        {
          action: 'Submitted',
          by: requestedBy,
          status: 'Pending',
          note: 'Vacancy requisition submitted for HR Manager approval.',
          timestamp
        }
      ]
    };

    requisitions.push(newRequisition);
    writeCollection('requisitions', requisitions);
    return newRequisition;
  }

  static updateAndResubmit(id, data) {
    const requisitions = this.getAll();
    const index = requisitions.findIndex(r => r.id === id);
    if (index === -1) return null;

    const current = requisitions[index];
    if (current.status === 'Approved' || current.status === 'Rejected') {
      throw new Error(`Cannot modify a requisition that is already ${current.status}`);
    }

    const timestamp = new Date().toISOString();
    const actor = (data.requested_by || current.requested_by || 'Hiring Manager').trim();
    const wasChangesRequested = current.status === 'Changes Requested';

    const updated = {
      ...current,
      title: data.title !== undefined ? data.title.trim() : current.title,
      department: data.department !== undefined ? data.department.trim() : current.department,
      headcount: data.headcount !== undefined ? Math.max(1, parseInt(data.headcount, 10) || 1) : current.headcount,
      justification: data.justification !== undefined ? data.justification.trim() : current.justification,
      budget_range: data.budget_range !== undefined ? data.budget_range.trim() : current.budget_range,
      priority: data.priority !== undefined ? data.priority : (current.priority || 'Normal'),
      requested_by: actor,
      status: 'Pending',
      updated_at: timestamp,
      history: [
        ...(Array.isArray(current.history) ? current.history : []),
        {
          action: wasChangesRequested ? 'Resubmitted' : 'Updated',
          by: actor,
          status: 'Pending',
          note: wasChangesRequested
            ? (data.resubmit_note ? data.resubmit_note.trim() : 'Updated per HR feedback and resubmitted for approval.')
            : 'Requisition details updated while pending review.',
          timestamp
        }
      ]
    };

    requisitions[index] = updated;
    writeCollection('requisitions', requisitions);
    return updated;
  }

  static review(id, { action, reviewed_by, reason, notes }) {
    const requisitions = this.getAll();
    const index = requisitions.findIndex(r => r.id === id);
    if (index === -1) return null;

    const current = requisitions[index];
    const reviewer = (reviewed_by || 'Elena Rostova (HR Manager)').trim();
    const timestamp = new Date().toISOString();
    const noteText = (notes || reason || '').trim();

    if (!['approve', 'reject', 'request_changes'].includes(action)) {
      throw new Error('Invalid review action. Must be approve, reject, or request_changes');
    }

    if (action === 'reject' && !noteText) {
      throw new Error('A rejection reason is required when rejecting a requisition');
    }

    if (action === 'request_changes' && !noteText) {
      throw new Error('Feedback notes are required when requesting changes');
    }

    let nextStatus = current.status;
    let historyAction = '';
    if (action === 'approve') {
      nextStatus = 'Approved';
      historyAction = 'Approved';
    } else if (action === 'reject') {
      nextStatus = 'Rejected';
      historyAction = 'Rejected';
    } else if (action === 'request_changes') {
      nextStatus = 'Changes Requested';
      historyAction = 'Changes Requested';
    }

    const updated = {
      ...current,
      status: nextStatus,
      reviewed_by: reviewer,
      reviewed_at: timestamp,
      updated_at: timestamp,
      approved_at: action === 'approve' ? timestamp : null,
      rejection_reason: action === 'reject' ? noteText : null,
      review_notes: action === 'reject' ? null : (noteText || current.review_notes || null),
      history: [
        ...(Array.isArray(current.history) ? current.history : []),
        {
          action: historyAction,
          by: reviewer,
          status: nextStatus,
          note: noteText || (action === 'approve' ? 'Requisition approved for job posting.' : ''),
          timestamp
        }
      ]
    };

    requisitions[index] = updated;
    writeCollection('requisitions', requisitions);
    return updated;
  }

  static delete(id) {
    let requisitions = this.getAll();
    const target = requisitions.find(r => r.id === id);
    if (!target) return { deleted: false, reason: 'Not found' };

    const postings = readCollection('job_postings');
    const linkedPosting = postings.find(p => p.requisition_id === id);
    if (linkedPosting) {
      throw new Error(`Cannot delete ${id} because it is linked to Job Posting ${linkedPosting.id}`);
    }

    requisitions = requisitions.filter(r => r.id !== id);
    writeCollection('requisitions', requisitions);
    return { deleted: true };
  }
}

Requisition.VALID_STATUSES = VALID_STATUSES;
module.exports = Requisition;
