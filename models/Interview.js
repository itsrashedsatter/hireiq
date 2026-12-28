const { readCollection, writeCollection } = require('../config/database');

const VALID_STATUSES = ['Scheduled', 'Rescheduled', 'Completed', 'Cancelled'];
const ACTIVE_STATUSES = ['Scheduled', 'Rescheduled'];

class Interview {
  static getAll() {
    return readCollection('interviews');
  }

  static findById(id) {
    return this.getAll().find(i => i.id === id) || null;
  }

  static findByApplicationId(applicationId) {
    return this.getAll().filter(i => i.application_id === applicationId);
  }

  // Extract YYYY-MM-DD from interview_date or ISO scheduled_at for teammate compatibility
  static getDateString(interview) {
    if (!interview) return '';
    if (interview.interview_date) {
      return String(interview.interview_date).slice(0, 10);
    }
    if (interview.scheduled_at) {
      return String(interview.scheduled_at).slice(0, 10);
    }
    return '';
  }

  // Format interview time slot consistently
  static getTimeSlot(interview) {
    if (!interview) return 'TBD';
    if (interview.start_time && interview.end_time) {
      return `${String(interview.start_time).slice(0, 5)} - ${String(interview.end_time).slice(0, 5)}`;
    }
    if (interview.start_time) {
      return String(interview.start_time).slice(0, 5);
    }
    if (interview.time) {
      return String(interview.time);
    }
    return 'TBD';
  }

  // Normalize panelist display whether stored as array or string
  static getPanelistLabel(interview) {
    if (!interview) return 'Unassigned';
    if (Array.isArray(interview.panelists) && interview.panelists.length > 0) {
      return interview.panelists.join(', ');
    }
    if (interview.panelist) {
      return String(interview.panelist);
    }
    if (interview.interviewer_name) {
      return String(interview.interviewer_name);
    }
    return 'Unassigned';
  }

  // Determine completion timestamp for a Completed interview
  static getCompletedTimestamp(interview) {
    if (!interview) return null;
    if (interview.completed_at) return interview.completed_at;
    const dateStr = this.getDateString(interview);
    if (dateStr) {
      const timePart = interview.end_time ? String(interview.end_time).slice(0, 5) : '17:00';
      return `${dateStr}T${timePart}:00Z`;
    }
    return interview.updated_at || interview.created_at || null;
  }

  static findForDate(dateStr) {
    return this.getAll()
      .filter(i => this.getDateString(i) === dateStr && i.status !== 'Cancelled')
      .sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')));
  }

  static findCompleted() {
    return this.getAll().filter(i => i.status === 'Completed');
  }

  static saveAll(interviews) {
    writeCollection('interviews', interviews);
    return interviews;
  }
}

Interview.VALID_STATUSES = VALID_STATUSES;
Interview.ACTIVE_STATUSES = ACTIVE_STATUSES;

module.exports = Interview;
