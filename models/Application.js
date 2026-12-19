const { readCollection, writeCollection } = require('../config/database');
const Candidate = require('./Candidate');
const JobPosting = require('./JobPosting');

const VALID_STATUSES = [
  'Applied',
  'Screening',
  'Shortlisted',
  'Interview',
  'Offer',
  'Hired',
  'Rejected'
];

const AUTO_REVEAL_STAGES = ['Shortlisted', 'Interview', 'Offer', 'Hired'];

class Application {
  static getAll() {
    return readCollection('applications');
  }

  static findById(id) {
    return this.getAll().find(a => a.id === id) || null;
  }

  static findByJobId(jobPostingId) {
    return this.getAll().filter(a => a.job_posting_id === jobPostingId);
  }

  static _generateNextId(applications) {
    let maxNum = 2000;
    for (const a of applications) {
      const match = /^APP-(\d+)$/i.exec(a.id || '');
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
    return `APP-${maxNum + 1}`;
  }

  // Duplicate check for the same job posting by email AND phone (blocks if either matches)
  static findDuplicate(jobPostingId, email, phone) {
    const normEmail = Candidate.normalizeEmail(email);
    const normPhone = Candidate.normalizePhone(phone);
    const jobApps = this.findByJobId(jobPostingId);

    for (const app of jobApps) {
      const candidate = Candidate.findById(app.candidate_id);
      const appEmail = Candidate.normalizeEmail(app.candidate_email || candidate?.email);
      const appPhone = Candidate.normalizePhone(app.candidate_phone || candidate?.phone);

      const emailMatch = Boolean(normEmail && appEmail && appEmail === normEmail);
      const phoneMatch = Boolean(normPhone && appPhone && appPhone === normPhone);

      if (emailMatch || phoneMatch) {
        const matchedBy = [];
        if (emailMatch) matchedBy.push('email');
        if (phoneMatch) matchedBy.push('phone');
        return {
          duplicate: true,
          matchedBy,
          existingApplication: app
        };
      }
    }

    return null;
  }

  static create(data) {
    const applications = this.getAll();
    const id = this._generateNextId(applications);
    const timestamp = new Date().toISOString();

    const newApp = {
      id,
      job_posting_id: data.job_posting_id,
      candidate_id: data.candidate_id,
      candidate_name: data.candidate_name,
      candidate_email: Candidate.normalizeEmail(data.candidate_email),
      candidate_phone: (data.candidate_phone || '').trim(),
      resume_file_name: data.resume_file_name,
      resume_mime_type: data.resume_mime_type || 'application/pdf',
      resume_size: Number(data.resume_size) || 0,
      resume_path: data.resume_path || null,
      cover_letter: (data.cover_letter || '').trim(),
      status: 'Applied',
      identity_revealed: false,
      revealed_by: null,
      revealed_at: null,
      reveal_reason: null,
      applied_at: timestamp,
      updated_at: timestamp,
      status_history: [
        {
          status: 'Applied',
          note: 'Application submitted via HireIQ Candidate Portal.',
          updated_by: data.candidate_name || 'Candidate',
          timestamp
        }
      ]
    };

    applications.push(newApp);
    writeCollection('applications', applications);
    return newApp;
  }

  // Real-time status lookup for candidates (by Application ID, Email, or Phone)
  static track({ application_id, email, phone } = {}) {
    const applications = this.getAll();
    const jobs = JobPosting.getAll();
    const candidates = Candidate.getAll();

    const jobsMap = {};
    for (const j of jobs) jobsMap[j.id] = j;
    const candMap = {};
    for (const c of candidates) candMap[c.id] = c;

    const queryId = (application_id || '').trim().toLowerCase();
    const queryEmail = Candidate.normalizeEmail(email);
    const queryPhone = Candidate.normalizePhone(phone);

    let matches = applications.filter(app => {
      const cand = candMap[app.candidate_id];
      const appEmail = Candidate.normalizeEmail(app.candidate_email || cand?.email);
      const appPhone = Candidate.normalizePhone(app.candidate_phone || cand?.phone);

      if (queryId && app.id.toLowerCase() !== queryId) return false;
      if (queryEmail && appEmail !== queryEmail) return false;
      if (queryPhone && appPhone !== queryPhone) return false;
      return true;
    });

    matches.sort((a, b) => new Date(b.applied_at) - new Date(a.applied_at));

    return matches.map(app => {
      const job = jobsMap[app.job_posting_id] || null;
      return {
        id: app.id,
        job_posting_id: app.job_posting_id,
        job_title: job ? job.title : 'Unknown Position',
        department: job ? job.department : 'General',
        location: job ? (job.location || 'Dhaka (Hybrid)') : 'N/A',
        job_type: job ? (job.job_type || 'Full-time') : 'Full-time',
        candidate_name: app.candidate_name,
        candidate_email: app.candidate_email,
        candidate_phone: app.candidate_phone,
        resume_file_name: app.resume_file_name,
        cover_letter: app.cover_letter,
        status: app.status,
        applied_at: app.applied_at,
        updated_at: app.updated_at,
        status_history: app.status_history || []
      };
    });
  }

  // Determines whether a candidate's PII must be hidden during Blind Screening (F7)
  static isIdentityHidden(application, jobPosting) {
    const blindEnabled = Boolean(
      jobPosting &&
        (jobPosting.blind_screening !== undefined
          ? jobPosting.blind_screening
          : jobPosting.blind_mode)
    );
    if (!blindEnabled) return false;
    if (application.identity_revealed) return false;
    if (AUTO_REVEAL_STAGES.includes(application.status)) return false;
    return true;
  }

  // Formats an application safely for screeners, masking PII whenever Blind Screening applies
  static formatForScreening(application, jobPosting, candidate) {
    const blindEnabled = Boolean(
      jobPosting &&
        (jobPosting.blind_screening !== undefined
          ? jobPosting.blind_screening
          : jobPosting.blind_mode)
    );
    const isHidden = this.isIdentityHidden(application, jobPosting);
    const resumeExt = (application.resume_file_name || '.pdf').toLowerCase().endsWith('.docx')
      ? '.docx'
      : '.pdf';

    const rawHistory = application.status_history || [];
    const safeHistory = isHidden
      ? rawHistory.map(entry => ({
          ...entry,
          updated_by: entry.status === 'Applied' ? 'Anonymous Candidate' : entry.updated_by
        }))
      : rawHistory;

    return {
      id: application.id,
      job_posting_id: application.job_posting_id,
      job_title: jobPosting ? jobPosting.title : 'Unknown Job',
      department: jobPosting ? jobPosting.department : 'General',
      location: jobPosting ? (jobPosting.location || 'Dhaka (Hybrid)') : 'N/A',
      job_type: jobPosting ? (jobPosting.job_type || 'Full-time') : 'Full-time',
      blind_screening: blindEnabled,
      is_masked: isHidden,
      identity_revealed: Boolean(application.identity_revealed),
      revealed_by: application.revealed_by || null,
      revealed_at: application.revealed_at || null,
      reveal_reason: application.reveal_reason || null,
      status: application.status,
      // PII fields (strictly masked when blind screening is active & not revealed)
      display_name: isHidden ? `Anonymous Candidate #${application.id}` : (candidate?.full_name || application.candidate_name),
      candidate_name: isHidden ? `Anonymous Candidate #${application.id}` : (candidate?.full_name || application.candidate_name),
      photo_url: isHidden ? null : (candidate?.photo_url || null),
      gender: isHidden ? 'Hidden' : (candidate?.gender || 'Not Specified'),
      age: isHidden ? 'Hidden' : (candidate?.age ?? 'Not Specified'),
      email: isHidden ? 'Hidden' : (candidate?.email || application.candidate_email),
      phone: isHidden ? 'Hidden' : (candidate?.phone || application.candidate_phone),
      resume_file_name: isHidden ? `Anonymized_Resume_${application.id}${resumeExt}` : application.resume_file_name,
      // Merit fields (always visible for objective evaluation)
      education: candidate?.education || 'Not Specified',
      experience_years: candidate?.experience_years ?? 0,
      skills: candidate?.skills || [],
      cover_letter: application.cover_letter || '',
      applied_at: application.applied_at,
      updated_at: application.updated_at,
      status_history: safeHistory
    };
  }

  static updateStatus(id, newStatus, { updated_by = 'Recruiter', note = '', autoRevealOnShortlist = true } = {}) {
    if (!VALID_STATUSES.includes(newStatus)) {
      throw new Error(`Invalid status "${newStatus}". Must be one of: ${VALID_STATUSES.join(', ')}`);
    }

    const applications = this.getAll();
    const index = applications.findIndex(a => a.id === id);
    if (index === -1) return null;

    const current = applications[index];
    const previousStatus = current.status;
    const wasRevealed = Boolean(current.identity_revealed);
    const timestamp = new Date().toISOString();

    current.status = newStatus;
    current.updated_at = timestamp;

    let newlyRevealed = false;
    if (autoRevealOnShortlist && AUTO_REVEAL_STAGES.includes(newStatus) && !wasRevealed) {
      current.identity_revealed = true;
      current.revealed_by = updated_by;
      current.revealed_at = timestamp;
      current.reveal_reason = `Auto-revealed upon moving to ${newStatus}`;
      newlyRevealed = true;
    }

    current.status_history = Array.isArray(current.status_history) ? current.status_history : [];
    current.status_history.push({
      status: newStatus,
      note: note || `Stage updated from ${previousStatus} to ${newStatus}.`,
      updated_by,
      timestamp
    });

    applications[index] = current;
    writeCollection('applications', applications);

    return {
      previousStatus,
      newStatus,
      newlyRevealed,
      application: current
    };
  }

  static revealIdentity(id, { revealed_by = 'Recruiter', reason = 'Manual identity reveal for screening review' } = {}) {
    const applications = this.getAll();
    const index = applications.findIndex(a => a.id === id);
    if (index === -1) return null;

    const current = applications[index];
    const alreadyRevealed = Boolean(current.identity_revealed);
    const timestamp = new Date().toISOString();

    current.identity_revealed = true;
    current.revealed_by = revealed_by;
    current.revealed_at = timestamp;
    current.reveal_reason = reason;
    current.updated_at = timestamp;

    applications[index] = current;
    writeCollection('applications', applications);

    return {
      alreadyRevealed,
      application: current
    };
  }
}

Application.VALID_STATUSES = VALID_STATUSES;
Application.AUTO_REVEAL_STAGES = AUTO_REVEAL_STAGES;
module.exports = Application;
