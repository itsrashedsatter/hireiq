/**
 * F6: Candidate Ranking & Auto-Shortlisting
 * Controller: validates requests and returns JSON.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const Ranking = require('../models/Ranking');

function fail(res, err) {
  const status = err.status || 500;
  res.status(status).json({ success: false, message: status === 500 ? `Server error: ${err.message}` : err.message });
}

function bool(v) {
  return v === true || v === 'true' || v === '1' || v === 1;
}

/** Returns an error message, or null when threshold / max_shortlist are valid. */
function checkRule({ threshold, max_shortlist }) {
  if (threshold !== undefined) {
    const t = Number(threshold);
    if (threshold === '' || threshold === null || !Number.isFinite(t) || t < 0 || t > 100) return 'Threshold must be a number from 0 to 100';
  }
  if (max_shortlist !== undefined && max_shortlist !== null && max_shortlist !== '') {
    const m = Number(max_shortlist);
    if (!Number.isInteger(m) || m < 1 || m > 500) return 'Maximum shortlist size must be a whole number from 1 to 500, or empty for no limit';
  }
  return null;
}

function normaliseMax(v) {
  return v === '' || v === null ? null : v === undefined ? undefined : Number(v);
}

/** Hides who the candidates are (blind review): names, email, headline, location. */
function blind(ranked) {
  return ranked.map((r, i) => ({
    ...r,
    candidate_name: `Candidate ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ''}`,
    email: null,
    headline: null,
    location: null,
    blind: true
  }));
}

exports.listJobs = (req, res) => {
  try {
    res.json({ success: true, data: Ranking.listJobs() });
  } catch (err) { fail(res, err); }
};

exports.rankJob = async (req, res) => {
  try {
    const result = await Ranking.rankJob(req.params.jobId, {
      include_closed: bool(req.query.include_closed),
      rescore: bool(req.query.rescore)
    });
    if (bool(req.query.blind)) result.ranked = blind(result.ranked);
    res.json({ success: true, data: result });
  } catch (err) { fail(res, err); }
};

exports.getRule = (req, res) => {
  try {
    if (!require('../models/JobPosting').getAll().some(j => j.id === req.params.jobId)) {
      return res.status(404).json({ success: false, message: `Job posting ${req.params.jobId} not found` });
    }
    res.json({ success: true, data: Ranking.getRule(req.params.jobId) });
  } catch (err) { fail(res, err); }
};

exports.saveRule = (req, res) => {
  try {
    if (!require('../models/JobPosting').getAll().some(j => j.id === req.params.jobId)) {
      return res.status(404).json({ success: false, message: `Job posting ${req.params.jobId} not found` });
    }
    const body = req.body || {};
    const problem = checkRule(body);
    if (problem) return res.status(400).json({ success: false, message: problem });
    const rule = Ranking.saveRule(req.params.jobId, {
      threshold: body.threshold,
      max_shortlist: normaliseMax(body.max_shortlist),
      notify_candidates: body.notify_candidates
    }, { actor: req.actor });
    res.json({ success: true, message: 'Shortlist rule saved', data: rule });
  } catch (err) { fail(res, err); }
};

exports.autoShortlist = async (req, res) => {
  try {
    const body = req.body || {};
    const problem = checkRule(body);
    if (problem) return res.status(400).json({ success: false, message: problem });
    const result = await Ranking.autoShortlist(req.params.jobId, {
      preview: bool(body.preview),
      threshold: body.threshold,
      max_shortlist: normaliseMax(body.max_shortlist),
      notify: body.notify,
      actor: req.actor
    });
    const n = result.shortlisted.length;
    const message = result.preview
      ? `${n} applicant${n === 1 ? '' : 's'} would be shortlisted`
      : n ? `Shortlisted ${n} applicant${n === 1 ? '' : 's'}${result.notified ? ` and emailed ${result.notified}` : ''}` : 'No applicants met the shortlist rule';
    res.json({ success: true, message, data: result });
  } catch (err) { fail(res, err); }
};

exports.bulkAction = async (req, res) => {
  try {
    const { application_ids, action, reason, notify } = req.body || {};
    if (!Array.isArray(application_ids) || !application_ids.length) {
      return res.status(400).json({ success: false, message: 'Select at least one applicant' });
    }
    if (application_ids.length > 200) {
      return res.status(400).json({ success: false, message: 'Select at most 200 applicants at a time' });
    }
    if (!Ranking.BULK_ACTIONS.includes(action)) {
      return res.status(400).json({ success: false, message: `Action must be one of: ${Ranking.BULK_ACTIONS.join(', ')}` });
    }
    if (reason && String(reason).length > 300) {
      return res.status(400).json({ success: false, message: 'Reason must be 300 characters or fewer' });
    }
    const result = await Ranking.bulkAction(req.params.jobId, {
      application_ids: application_ids.map(String),
      action,
      reason: reason ? String(reason).trim() : null,
      notify: bool(notify),
      actor: req.actor
    });
    const verb = action === 'shortlist' ? 'Shortlisted' : 'Rejected';
    res.json({ success: true, message: `${verb} ${result.updated.length}, skipped ${result.skipped.length}`, data: result });
  } catch (err) { fail(res, err); }
};
