const JobMatchResult = require('../models/JobMatchResult');

// GET /api/job-matches
exports.getMatches = async (req, res) => {
  try {
    const { job_posting_id, min_score, search } = req.query;
    const matches = JobMatchResult.findWithFilters({ job_posting_id, min_score, search });
    return res.status(200).json({
      success: true,
      count: matches.length,
      data: matches
    });
  } catch (error) {
    console.error('Error fetching job matches:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving job match results' });
  }
};

// GET /api/job-matches/metrics
exports.getMetrics = async (req, res) => {
  try {
    const metrics = JobMatchResult.getSummaryMetrics();
    return res.status(200).json({ success: true, data: metrics });
  } catch (error) {
    console.error('Error fetching match metrics:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving match metrics' });
  }
};

// GET /api/job-matches/candidates
exports.getCandidateResumes = async (req, res) => {
  try {
    const { job_posting_id } = req.query;
    const resumes = JobMatchResult.getParsedResumes(job_posting_id);
    return res.status(200).json({
      success: true,
      count: resumes.length,
      data: resumes
    });
  } catch (error) {
    console.error('Error fetching candidate resumes:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving candidate resumes' });
  }
};

// GET /api/job-matches/:id
exports.getMatchById = async (req, res) => {
  try {
    const match = JobMatchResult.getById(req.params.id);
    if (!match) {
      return res.status(404).json({ success: false, message: 'Job match result not found' });
    }
    return res.status(200).json({ success: true, data: match });
  } catch (error) {
    console.error('Error fetching match result:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving match result' });
  }
};

// POST /api/job-matches/evaluate
exports.evaluateMatch = async (req, res) => {
  try {
    const { application_id, job_posting_id, custom_resume } = req.body;

    if (!application_id && !custom_resume) {
      return res.status(400).json({
        success: false,
        message: 'Provide either application_id or custom_resume details'
      });
    }

    if (custom_resume && !custom_resume.resume_text && (!custom_resume.skills || custom_resume.skills.length === 0)) {
      return res.status(400).json({
        success: false,
        message: 'Resume text or skills are required to evaluate a custom candidate'
      });
    }

    const result = await JobMatchResult.evaluate({ application_id, job_posting_id, custom_resume });
    return res.status(201).json({
      success: true,
      message: `Computed AI match score ${result.score}/100 for ${result.candidate_name}`,
      data: result
    });
  } catch (error) {
    console.error('Error evaluating match:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// POST /api/job-matches/evaluate-job/:jobId
exports.evaluateAllForJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    const results = await JobMatchResult.evaluateAllForJob(jobId);
    return res.status(200).json({
      success: true,
      count: results.length,
      message: `Scored ${results.length} applicant(s) for ${jobId}`,
      data: results
    });
  } catch (error) {
    console.error('Error batch evaluating job:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// DELETE /api/job-matches/:id
exports.deleteMatch = async (req, res) => {
  try {
    const deleted = JobMatchResult.delete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Match result not found' });
    }
    return res.status(200).json({
      success: true,
      message: `Match result ${req.params.id} deleted`
    });
  } catch (error) {
    console.error('Error deleting match result:', error);
    return res.status(500).json({ success: false, message: 'Server error deleting match result' });
  }
};
