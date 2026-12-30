/**
 * F15: Talent Pool & Past-Candidate Re-Matching
 * Controller: validates requests and returns JSON.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const TalentPool = require('../models/TalentPool');

function fail(res, err) {
  const status = err.status || 500;
  res.status(status).json({ success: false, message: status === 500 ? `Server error: ${err.message}` : err.message });
}

function bool(v) {
  return v === true || v === 'true' || v === '1' || v === 1;
}

/** Returns [score, error]. Empty means the default. */
function minScore(v, fallback) {
  if (v === undefined || v === '' || v === null) return [fallback, null];
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) return [null, 'Minimum score must be a number from 0 to 100'];
  return [n, null];
}

exports.list = (req, res) => {
  try {
    const { status, source, search, skill } = req.query;
    if (status && status !== 'All' && !TalentPool.STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: `Status must be one of: All, ${TalentPool.STATUSES.join(', ')}` });
    }
    if (source && source !== 'All' && !TalentPool.SOURCES.includes(source)) {
      return res.status(400).json({ success: false, message: `Source must be one of: All, ${TalentPool.SOURCES.join(', ')}` });
    }
    const rows = TalentPool.list({ status: status || 'Active', source, search, skill });
    res.json({ success: true, count: rows.length, metrics: TalentPool.getMetrics(), data: rows });
  } catch (err) { fail(res, err); }
};

exports.add = (req, res) => {
  try {
    const { candidate_id, note } = req.body || {};
    if (!candidate_id) return res.status(400).json({ success: false, message: 'candidate_id is required' });
    const entry = TalentPool.add(String(candidate_id), { note: note ? String(note).trim() : null, actor: req.actor });
    res.status(201).json({ success: true, message: 'Added to the talent pool', data: TalentPool.decorate(entry) });
  } catch (err) { fail(res, err); }
};

exports.remove = (req, res) => {
  try {
    const { reason, do_not_contact } = req.body || {};
    if (reason && String(reason).length > TalentPool.MAX_NOTE) {
      return res.status(400).json({ success: false, message: `Reason must be ${TalentPool.MAX_NOTE} characters or fewer` });
    }
    const entry = TalentPool.remove(req.params.id, { reason: reason ? String(reason).trim() : null, do_not_contact: bool(do_not_contact), actor: req.actor });
    res.json({ success: true, message: 'Removed from the talent pool', data: entry });
  } catch (err) { fail(res, err); }
};

exports.sync = (req, res) => {
  try {
    const added = TalentPool.sync({ actor: req.actor });
    res.json({ success: true, message: `Added ${added.length} past candidate${added.length === 1 ? '' : 's'}`, data: { added } });
  } catch (err) { fail(res, err); }
};

exports.rematch = async (req, res) => {
  try {
    const body = req.body || {};
    const [min, problem] = minScore(body.min_score, 0);
    if (problem) return res.status(400).json({ success: false, message: problem });
    const result = await TalentPool.rematch(req.params.jobId, {
      min_score: min,
      include_dismissed: bool(body.include_dismissed),
      rescore: bool(body.rescore)
    });
    res.json({ success: true, data: result });
  } catch (err) { fail(res, err); }
};

exports.invite = (req, res) => {
  try {
    const { candidate_id } = req.body || {};
    if (!candidate_id) return res.status(400).json({ success: false, message: 'candidate_id is required' });
    const result = TalentPool.invite(req.params.jobId, String(candidate_id), { actor: req.actor });
    res.status(201).json({ success: true, message: `Invited: application ${result.application.id} created`, data: result });
  } catch (err) { fail(res, err); }
};

exports.dismiss = (req, res) => {
  try {
    const { candidate_id, reason } = req.body || {};
    if (!candidate_id) return res.status(400).json({ success: false, message: 'candidate_id is required' });
    if (reason && String(reason).length > 300) return res.status(400).json({ success: false, message: 'Reason must be 300 characters or fewer' });
    const m = TalentPool.dismiss(req.params.jobId, String(candidate_id), { reason: reason ? String(reason).trim() : null, actor: req.actor });
    res.json({ success: true, message: 'Suggestion dismissed', data: m });
  } catch (err) { fail(res, err); }
};

exports.opportunities = async (req, res) => {
  try {
    const [min, problem] = minScore(req.query.min_score, 70);
    if (problem) return res.status(400).json({ success: false, message: problem });
    res.json({ success: true, data: await TalentPool.opportunities({ min_score: min }) });
  } catch (err) { fail(res, err); }
};
