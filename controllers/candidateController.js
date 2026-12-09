/**
 * F14: Candidate Profile, Search & History
 * Controller: candidate search, profiles, edits, applications and timeline.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const Candidate = require('../models/Candidate');
const Application = require('../models/Application');
const CandidateEvent = require('../models/CandidateEvent');
const JobPosting = require('../models/JobPosting');
const Resume = require('../models/Resume');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function serverError(res, error, what) {
  console.error(`Error ${what}:`, error);
  return res.status(500).json({ success: false, message: `Server error ${what}` });
}

// GET /api/candidates
exports.searchCandidates = async (req, res) => {
  try {
    const { sort, education_level } = req.query;
    if (sort && !['relevance', 'recent', 'experience', 'name'].includes(sort)) {
      return res.status(400).json({ success: false, message: 'sort must be one of: relevance, recent, experience, name' });
    }
    if (education_level && !Candidate.EDUCATION_LEVELS.includes(education_level)) {
      return res.status(400).json({ success: false, message: `education_level must be one of: ${Candidate.EDUCATION_LEVELS.join(', ')}` });
    }
    const { min_experience: min, max_experience: max } = req.query;
    if (min && max && !isNaN(parseFloat(min)) && !isNaN(parseFloat(max)) && parseFloat(min) > parseFloat(max)) {
      return res.status(400).json({ success: false, message: 'Minimum experience cannot be more than maximum experience' });
    }
    const result = Candidate.search(req.query);
    return res.status(200).json({
      success: true,
      count: result.data.length,
      total: result.total,
      page: result.page,
      pages: result.pages,
      sort: result.sort,
      data: result.data
    });
  } catch (error) {
    return serverError(res, error, 'searching candidates');
  }
};

// GET /api/candidates/metrics
exports.getMetrics = async (req, res) => {
  try {
    return res.status(200).json({ success: true, data: Candidate.getSummaryMetrics() });
  } catch (error) {
    return serverError(res, error, 'retrieving candidate metrics');
  }
};

// GET /api/candidates/:id
exports.getProfile = async (req, res) => {
  try {
    const profile = Candidate.getProfile(req.params.id);
    if (!profile) return res.status(404).json({ success: false, message: 'Candidate not found' });
    return res.status(200).json({ success: true, data: profile });
  } catch (error) {
    return serverError(res, error, 'retrieving candidate');
  }
};

// PUT /api/candidates/:id
exports.updateProfile = async (req, res) => {
  try {
    const { email, tags, full_name } = req.body;
    if (email && !EMAIL_RE.test(email)) {
      return res.status(400).json({ success: false, message: 'Invalid email address' });
    }
    if (full_name !== undefined && !String(full_name || '').trim()) {
      return res.status(400).json({ success: false, message: 'Name cannot be empty' });
    }
    if (tags !== undefined && !Array.isArray(tags)) {
      return res.status(400).json({ success: false, message: 'Tags must be an array' });
    }
    if (Array.isArray(tags) && tags.length > Candidate.MAX_TAGS) {
      return res.status(400).json({ success: false, message: `A candidate can have at most ${Candidate.MAX_TAGS} tags` });
    }
    if (email) {
      const other = Candidate.findByEmail(email, req.params.id);
      if (other) {
        return res.status(409).json({ success: false, message: `Another profile (${other.id}) already uses this email. Merge the profiles instead.` });
      }
    }
    const profile = Candidate.update(req.params.id, req.body, { actor: req.actor });
    if (!profile) return res.status(404).json({ success: false, message: 'Candidate not found' });
    return res.status(200).json({ success: true, message: 'Profile updated', data: profile });
  } catch (error) {
    return serverError(res, error, 'updating candidate');
  }
};

// POST /api/candidates/:id/unlock   { fields: [...] }
exports.unlockFields = async (req, res) => {
  try {
    const fields = Array.isArray(req.body.fields) ? req.body.fields.filter(f => Candidate.EDITABLE_FIELDS.includes(f)) : [];
    if (!fields.length) {
      return res.status(400).json({ success: false, message: `fields must list one or more of: ${Candidate.EDITABLE_FIELDS.join(', ')}` });
    }
    const profile = Candidate.unlockFields(req.params.id, fields, { actor: req.actor });
    if (!profile) return res.status(404).json({ success: false, message: 'Candidate not found' });
    return res.status(200).json({ success: true, message: 'Fields restored from the latest resume', data: profile });
  } catch (error) {
    return serverError(res, error, 'restoring fields');
  }
};

// GET /api/candidates/:id/timeline?type=
exports.getTimeline = async (req, res) => {
  try {
    if (!Candidate.getById(req.params.id)) return res.status(404).json({ success: false, message: 'Candidate not found' });
    const { type } = req.query;
    if (type && type !== 'All' && !CandidateEvent.EVENT_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: `Unknown event type. Use one of: ${CandidateEvent.EVENT_TYPES.join(', ')}` });
    }
    const events = CandidateEvent.getForCandidate(req.params.id, { type });
    return res.status(200).json({ success: true, count: events.length, data: events });
  } catch (error) {
    return serverError(res, error, 'retrieving timeline');
  }
};

// GET /api/candidates/:id/duplicates
exports.getDuplicates = async (req, res) => {
  try {
    const duplicates = Candidate.findPossibleDuplicates(req.params.id);
    if (!duplicates) return res.status(404).json({ success: false, message: 'Candidate not found' });
    return res.status(200).json({ success: true, count: duplicates.length, data: duplicates });
  } catch (error) {
    return serverError(res, error, 'finding duplicates');
  }
};

// POST /api/candidates/:id/merge   { source_id }
exports.mergeProfiles = async (req, res) => {
  try {
    const { source_id } = req.body;
    if (!source_id) return res.status(400).json({ success: false, message: 'source_id is required' });
    if (source_id === req.params.id) return res.status(400).json({ success: false, message: 'A profile cannot be merged into itself' });
    const profile = Candidate.merge(req.params.id, source_id, { actor: req.actor });
    if (!profile) return res.status(404).json({ success: false, message: 'One of the candidate profiles was not found' });
    return res.status(200).json({ success: true, message: `Merged ${source_id} into ${req.params.id}`, data: profile });
  } catch (error) {
    return serverError(res, error, 'merging profiles');
  }
};

// POST /api/candidates/:id/applications   { job_posting_id, resume_id? }
exports.addApplication = async (req, res) => {
  try {
    const candidate = Candidate.getById(req.params.id);
    if (!candidate) return res.status(404).json({ success: false, message: 'Candidate not found' });
    const { job_posting_id } = req.body;
    if (!job_posting_id) return res.status(400).json({ success: false, message: 'job_posting_id is required' });
    const job = JobPosting.getAll().find(j => j.id === job_posting_id);
    if (!job) {
      return res.status(400).json({ success: false, message: `Job posting ${job_posting_id} does not exist` });
    }
    if (job.status === 'Closed') {
      return res.status(400).json({ success: false, message: `${job.title} is closed and no longer accepts applications` });
    }
    const resumeId = req.body.resume_id || candidate.latest_resume_id || null;
    if (resumeId && !candidate.resume_ids.includes(resumeId)) {
      return res.status(400).json({ success: false, message: 'That resume does not belong to this candidate' });
    }
    if (Application.findByCandidateAndJob(candidate.id, job_posting_id)) {
      return res.status(409).json({ success: false, message: 'This candidate has already applied to that job' });
    }
    const { application } = Application.createOrResubmit({
      candidate_id: candidate.id,
      job_posting_id,
      resume_id: resumeId,
      source: req.body.source || null,
      actor: req.actor
    });
    return res.status(201).json({ success: true, message: 'Application added', data: application });
  } catch (error) {
    return serverError(res, error, 'adding application');
  }
};

// PATCH /api/applications/:id/stage   { stage, reason? }
exports.updateApplicationStage = async (req, res) => {
  try {
    const { stage, reason } = req.body;
    if (!stage) return res.status(400).json({ success: false, message: 'stage is required' });
    if (!Application.STAGES.includes(stage)) {
      return res.status(400).json({ success: false, message: `Invalid stage. Must be one of: ${Application.STAGES.join(', ')}` });
    }
    const updated = Application.updateStage(req.params.id, stage, { actor: req.actor, reason });
    if (!updated) return res.status(404).json({ success: false, message: 'Application not found' });
    return res.status(200).json({ success: true, message: `Stage changed to ${stage}`, data: updated });
  } catch (error) {
    return serverError(res, error, 'updating application stage');
  }
};

// GET /api/applications/:id
exports.getApplication = async (req, res) => {
  try {
    const app = Application.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'Application not found' });
    const resume = app.resume_id ? Resume.findById(app.resume_id, { includeRawText: false }) : null;
    return res.status(200).json({ success: true, data: { ...app, resume } });
  } catch (error) {
    return serverError(res, error, 'retrieving application');
  }
};
