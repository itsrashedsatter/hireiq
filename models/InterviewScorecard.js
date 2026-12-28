const { readCollection, writeCollection } = require('../config/database');

const UNSUBMITTED_STATUSES = ['draft', 'pending'];

class InterviewScorecard {
  static getAll() {
    return readCollection('scorecards');
  }

  static findById(id) {
    return this.getAll().find(s => s.id === id) || null;
  }

  static findByInterviewId(interviewId) {
    return this.getAll().filter(s => s.interview_id === interviewId);
  }

  // A scorecard counts as submitted feedback unless marked Draft/Pending without submission
  static isSubmitted(scorecard) {
    if (!scorecard) return false;
    const status = String(scorecard.status || '').trim().toLowerCase();
    if (status && UNSUBMITTED_STATUSES.includes(status)) {
      return false;
    }
    if (status === 'submitted' || status === 'completed') {
      return true;
    }
    return Boolean(
      scorecard.submitted_at ||
      scorecard.overall_score !== undefined ||
      scorecard.overall_rating !== undefined ||
      scorecard.recommendation
    );
  }

  static hasSubmittedFeedback(interviewId, allScorecards = null) {
    const scorecards = Array.isArray(allScorecards) ? allScorecards : this.getAll();
    return scorecards.some(s => s.interview_id === interviewId && this.isSubmitted(s));
  }

  static saveAll(scorecards) {
    writeCollection('scorecards', scorecards);
    return scorecards;
  }
}

module.exports = InterviewScorecard;
