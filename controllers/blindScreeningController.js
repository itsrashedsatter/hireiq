const JobPosting = require('../models/JobPosting');
const Candidate = require('../models/Candidate');
const Application = require('../models/Application');
const AuditLog = require('../models/AuditLog');

// GET /api/blind-screening/metrics
exports.getMetrics = async (req, res) => {
  try {
    const jobs = JobPosting.findWithFilters({});
    const apps = Application.getAll();
    const jobsMap = {};
    for (const j of jobs) jobsMap[j.id] = j;

    let blindEnabledJobs = 0;
    for (const j of jobs) {
      if (j.blind_screening) blindEnabledJobs++;
    }

    let maskedApps = 0;
    let revealedApps = 0;
    let shortlistedApps = 0;

    for (const a of apps) {
      const job = jobsMap[a.job_posting_id];
      if (Application.isIdentityHidden(a, job)) {
        maskedApps++;
      } else {
        revealedApps++;
      }
      if (Application.AUTO_REVEAL_STAGES.includes(a.status)) {
        shortlistedApps++;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        total_jobs: jobs.length,
        blind_enabled_jobs: blindEnabledJobs,
        blind_disabled_jobs: jobs.length - blindEnabledJobs,
        total_applications: apps.length,
        masked_applications: maskedApps,
        revealed_applications: revealedApps,
        shortlisted_applications: shortlistedApps
      }
    });
  } catch (error) {
    console.error('Error fetching blind screening metrics:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving blind screening metrics' });
  }
};

// GET /api/blind-screening/jobs
exports.getJobsWithBlindStatus = async (req, res) => {
  try {
    const jobs = JobPosting.findWithFilters({});
    const apps = Application.getAll();

    const data = jobs.map(job => {
      const jobApps = apps.filter(a => a.job_posting_id === job.id);
      const maskedCount = jobApps.filter(a => Application.isIdentityHidden(a, job)).length;
      const shortlistedCount = jobApps.filter(a => Application.AUTO_REVEAL_STAGES.includes(a.status)).length;
      return {
        id: job.id,
        title: job.title,
        department: job.department,
        location: job.location,
        job_type: job.job_type,
        status: job.status,
        blind_screening: Boolean(job.blind_screening),
        total_applications: jobApps.length,
        masked_count: maskedCount,
        revealed_count: jobApps.length - maskedCount,
        shortlisted_count: shortlistedCount
      };
    });

    return res.status(200).json({
      success: true,
      count: data.length,
      data
    });
  } catch (error) {
    console.error('Error fetching jobs blind status:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving jobs' });
  }
};

// PATCH /api/blind-screening/jobs/:jobId/toggle
exports.toggleJobBlindScreening = async (req, res) => {
  try {
    const { jobId } = req.params;
    const { blind_screening, actor_name, actor_role, actor_id, reason } = req.body;

    const result = JobPosting.setBlindScreening(jobId, blind_screening);
    if (!result) {
      return res.status(404).json({ success: false, message: `Job posting ${jobId} not found` });
    }

    const oldLabel = result.previous ? 'Enabled' : 'Disabled';
    const newLabel = result.current ? 'Enabled' : 'Disabled';

    const auditEntry = AuditLog.record({
      action: 'BLIND_MODE_TOGGLE',
      user: actor_name || 'Saad Bin Shadi Srabon',
      user_id: actor_id || 'USR-101',
      role: actor_role || 'Admin',
      target: `Job ${result.job.id} (${result.job.title})`,
      old_value: oldLabel,
      new_value: newLabel,
      details:
        reason ||
        `Blind Screening Mode ${result.current ? 'enabled' : 'disabled'} for ${result.job.title}.`
    });

    return res.status(200).json({
      success: true,
      message: `Blind Screening Mode ${result.current ? 'enabled' : 'disabled'} for ${result.job.title}`,
      data: result.job,
      audit_log: auditEntry
    });
  } catch (error) {
    console.error('Error toggling blind screening:', error);
    return res.status(500).json({ success: false, message: 'Server error toggling blind screening mode' });
  }
};

// GET /api/blind-screening/applications
exports.getScreeningApplications = async (req, res) => {
  try {
    const { job_posting_id, status, mask_state } = req.query;
    const jobs = JobPosting.findWithFilters({});
    const candidates = Candidate.getAll();
    const applications = Application.getAll();

    const jobsMap = {};
    for (const j of jobs) jobsMap[j.id] = j;
    const candMap = {};
    for (const c of candidates) candMap[c.id] = c;

    let formatted = applications.map(app => {
      const job = jobsMap[app.job_posting_id] || null;
      const candidate = candMap[app.candidate_id] || null;
      return Application.formatForScreening(app, job, candidate);
    });

    if (job_posting_id && job_posting_id !== 'All') {
      formatted = formatted.filter(a => a.job_posting_id === job_posting_id);
    }

    if (status && status !== 'All') {
      formatted = formatted.filter(a => a.status.toLowerCase() === status.toLowerCase());
    }

    if (mask_state === 'masked') {
      formatted = formatted.filter(a => a.is_masked);
    } else if (mask_state === 'revealed') {
      formatted = formatted.filter(a => !a.is_masked);
    }

    formatted.sort((a, b) => new Date(b.applied_at) - new Date(a.applied_at));

    return res.status(200).json({
      success: true,
      count: formatted.length,
      data: formatted
    });
  } catch (error) {
    console.error('Error fetching screening applications:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving applications' });
  }
};

// GET /api/blind-screening/applications/:applicationId
exports.getScreeningApplicationById = async (req, res) => {
  try {
    const appRecord = Application.findById(req.params.applicationId);
    if (!appRecord) {
      return res.status(404).json({ success: false, message: `Application ${req.params.applicationId} not found` });
    }
    const job = JobPosting.findById(appRecord.job_posting_id);
    const candidate = Candidate.findById(appRecord.candidate_id);

    return res.status(200).json({
      success: true,
      data: Application.formatForScreening(appRecord, job, candidate)
    });
  } catch (error) {
    console.error('Error fetching screening application:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving application' });
  }
};

// POST /api/blind-screening/applications/:applicationId/reveal
exports.revealCandidateIdentity = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const { actor_name, actor_role, actor_id, reason } = req.body;

    const existing = Application.findById(applicationId);
    if (!existing) {
      return res.status(404).json({ success: false, message: `Application ${applicationId} not found` });
    }

    const job = JobPosting.findById(existing.job_posting_id);
    const candidate = Candidate.findById(existing.candidate_id);
    const actor = (actor_name || 'Elena Rostova').trim();
    const role = (actor_role || 'HR Manager').trim();
    const revealReason = (reason || 'Manual identity reveal requested during screening review').trim();

    const wasHidden = Application.isIdentityHidden(existing, job);
    const result = Application.revealIdentity(applicationId, {
      revealed_by: actor,
      reason: revealReason
    });

    const auditEntry = AuditLog.record({
      action: 'IDENTITY_REVEAL',
      user: actor,
      user_id: actor_id || null,
      role,
      target: `Application ${existing.id} (${existing.job_posting_id})`,
      old_value: wasHidden ? 'Hidden (Blind Mode)' : 'Visible',
      new_value: 'Revealed (Manual Reveal)',
      details: revealReason
    });

    return res.status(200).json({
      success: true,
      message: `Candidate identity revealed for ${existing.id} and logged in Audit Trail`,
      data: Application.formatForScreening(result.application, job, candidate),
      audit_log: auditEntry
    });
  } catch (error) {
    console.error('Error revealing candidate identity:', error);
    return res.status(500).json({ success: false, message: 'Server error revealing candidate identity' });
  }
};

// POST /api/blind-screening/applications/:applicationId/shortlist
exports.shortlistApplication = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const { actor_name, actor_role, actor_id, note } = req.body;

    const existing = Application.findById(applicationId);
    if (!existing) {
      return res.status(404).json({ success: false, message: `Application ${applicationId} not found` });
    }

    const job = JobPosting.findById(existing.job_posting_id);
    const candidate = Candidate.findById(existing.candidate_id);
    const actor = (actor_name || 'Elena Rostova').trim();
    const role = (actor_role || 'HR Manager').trim();
    const wasHidden = Application.isIdentityHidden(existing, job);
    const shortlistNote = (note || 'Shortlisted based on objective skills and experience evaluation.').trim();

    const updated = Application.updateStatus(applicationId, 'Shortlisted', {
      updated_by: actor,
      note: shortlistNote,
      autoRevealOnShortlist: true
    });

    const createdLogs = [];

    // Log stage transition in AuditLog
    createdLogs.push(
      AuditLog.record({
        action: 'STAGE_CHANGE',
        user: actor,
        user_id: actor_id || null,
        role,
        target: `Application ${existing.id} (${existing.job_posting_id})`,
        old_value: updated.previousStatus,
        new_value: 'Shortlisted',
        details: shortlistNote
      })
    );

    // If identity was hidden under Blind Screening, also log the automatic reveal
    if (wasHidden) {
      createdLogs.push(
        AuditLog.record({
          action: 'IDENTITY_REVEAL',
          user: actor,
          user_id: actor_id || null,
          role,
          target: `Application ${existing.id} (${existing.job_posting_id})`,
          old_value: 'Hidden (Blind Mode)',
          new_value: 'Revealed (Shortlisted)',
          details: 'Candidate identity automatically unmasked upon shortlisting.'
        })
      );
    }

    return res.status(200).json({
      success: true,
      message: wasHidden
        ? `Application ${existing.id} shortlisted — candidate identity automatically revealed and logged in Audit Trail`
        : `Application ${existing.id} shortlisted and logged in Audit Trail`,
      data: Application.formatForScreening(updated.application, job, candidate),
      audit_logs: createdLogs
    });
  } catch (error) {
    console.error('Error shortlisting application:', error);
    return res.status(500).json({ success: false, message: 'Server error shortlisting application' });
  }
};

// PATCH /api/blind-screening/applications/:applicationId/status
exports.updateScreeningStatus = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const { status, actor_name, actor_role, actor_id, note } = req.body;

    if (!status) {
      return res.status(400).json({ success: false, message: 'New status is required' });
    }

    if (status === 'Shortlisted') {
      return exports.shortlistApplication(req, res);
    }

    const existing = Application.findById(applicationId);
    if (!existing) {
      return res.status(404).json({ success: false, message: `Application ${applicationId} not found` });
    }

    const job = JobPosting.findById(existing.job_posting_id);
    const candidate = Candidate.findById(existing.candidate_id);
    const actor = (actor_name || 'Rashed Satter').trim();
    const role = (actor_role || 'Recruiter').trim();
    const wasHidden = Application.isIdentityHidden(existing, job);

    const updated = Application.updateStatus(applicationId, status, {
      updated_by: actor,
      note: note || `Updated application stage to ${status}`,
      autoRevealOnShortlist: true
    });

    const auditAction = status === 'Rejected' || status === 'Hired' ? 'HIRING_DECISION' : 'STAGE_CHANGE';
    const auditEntry = AuditLog.record({
      action: auditAction,
      user: actor,
      user_id: actor_id || null,
      role,
      target: `Application ${existing.id} (${existing.job_posting_id})`,
      old_value: updated.previousStatus,
      new_value: status,
      details: note || `Stage moved from ${updated.previousStatus} to ${status}.`
    });

    const extraLogs = [auditEntry];
    if (wasHidden && updated.newlyRevealed) {
      extraLogs.push(
        AuditLog.record({
          action: 'IDENTITY_REVEAL',
          user: actor,
          user_id: actor_id || null,
          role,
          target: `Application ${existing.id} (${existing.job_posting_id})`,
          old_value: 'Hidden (Blind Mode)',
          new_value: `Revealed (${status})`,
          details: `Identity automatically unmasked upon advancing to ${status}.`
        })
      );
    }

    return res.status(200).json({
      success: true,
      message: `Application ${existing.id} moved to ${status}`,
      data: Application.formatForScreening(updated.application, job, candidate),
      audit_logs: extraLogs
    });
  } catch (error) {
    console.error('Error updating screening status:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};
