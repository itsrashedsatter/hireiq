/**
 * F15: Talent Pool & Past-Candidate Re-Matching
 * Model: TalentPool — past candidates worth contacting again, and their
 * match suggestions for new jobs.
 *
 *  - A candidate joins the pool automatically when their last open
 *    application is Rejected or Withdrawn, or a recruiter adds them by hand.
 *  - Re-matching scores every active pool member against a job with the
 *    F5 engine (through MatchScore) and saves each suggestion.
 *  - Inviting a suggestion creates an application (source "Talent Pool");
 *    while that application is open the member is "Re-engaged", and they
 *    return to Active if it is closed again.
 *  - A recruiter can remove someone, optionally marking them
 *    "do not contact" so they are never added back automatically.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const { nextId } = require('../config/ids');
const { readCollection, writeCollection } = require('../config/database');
const CandidateEvent = require('./CandidateEvent');

const POOL = 'talent_pool';
const MATCHES = 'talent_matches';
const STATUSES = ['Active', 'Re-engaged', 'Removed'];
const SOURCES = ['Rejected', 'Withdrawn', 'Manual'];
const CLOSED_STAGES = ['Hired', 'Rejected', 'Withdrawn'];
const MAX_NOTE = 500;

class PoolError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// Lazy requires: Application and Candidate require this model back
const Application = () => require('./Application');
const Candidate = () => require('./Candidate');
const JobPosting = () => require('./JobPosting');
const MatchScore = () => require('./MatchScore');

function jobTitle(id) {
  const j = JobPosting().getAll().find(x => x.id === id);
  return j ? j.title : id;
}

function latestResume(candidate) {
  if (!candidate || !candidate.latest_resume_id) return null;
  return readCollection('resumes').find(r => r.id === candidate.latest_resume_id) || null;
}

class TalentPool {
  static getAll() {
    return readCollection(POOL);
  }

  static saveAll(list) {
    writeCollection(POOL, list);
  }

  /** The candidate's current entry (Active or Re-engaged), if any. */
  static findCurrent(candidateId, list = this.getAll()) {
    return list.find(e => e.candidate_id === candidateId && e.status !== 'Removed') || null;
  }

  static findLatest(candidateId, list = this.getAll()) {
    return list.filter(e => e.candidate_id === candidateId)
      .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))[0] || null;
  }

  static getForCandidate(candidateId) {
    const e = this.findLatest(candidateId);
    return e ? { id: e.id, status: e.status, source: e.source, do_not_contact: Boolean(e.do_not_contact), added_at: e.added_at } : null;
  }

  /**
   * Why this candidate can't be in the pool right now, or null if they can.
   * Hired people work here, and anyone with an open application is busy.
   */
  static ineligibleReason(candidateId) {
    const apps = Application().getAll().filter(a => a.candidate_id === candidateId);
    if (apps.some(a => a.stage === 'Hired')) return 'Hired candidates are not added to the talent pool';
    return null;
  }

  static addEntry({ candidate_id, source, note = null, source_application_id = null, actor = null, at = null }) {
    const list = this.getAll();
    const timestamp = at || new Date().toISOString();
    const hasOpen = Application().getAll().some(a => a.candidate_id === candidate_id && !CLOSED_STAGES.includes(a.stage));
    const entry = {
      id: nextId('POOL', list),
      candidate_id,
      status: hasOpen ? 'Re-engaged' : 'Active',
      source,
      source_application_id,
      source_job_title: source_application_id ? jobTitle((Application().getAll().find(a => a.id === source_application_id) || {}).job_posting_id) : null,
      note,
      do_not_contact: false,
      added_by: actor ? actor.name : 'System',
      added_at: timestamp,
      updated_at: timestamp,
      last_matched_at: null,
      history: [{ status: hasOpen ? 'Re-engaged' : 'Active', at: timestamp, by: actor ? actor.name : 'System', note: note || source }]
    };
    list.push(entry);
    this.saveAll(list);
    CandidateEvent.record({
      candidate_id,
      type: 'talent_pool_added',
      title: source === 'Manual' ? 'Added to the talent pool' : `Added to the talent pool after being ${source.toLowerCase()}`,
      details: note || (entry.source_job_title ? `From ${entry.source_job_title}` : null),
      actor,
      related: { pool_id: entry.id, application_id: source_application_id },
      at: timestamp
    });
    return entry;
  }

  static setStatus(entry, status, { actor = null, note = null, list } = {}) {
    const timestamp = new Date().toISOString();
    entry.status = status;
    entry.updated_at = timestamp;
    entry.history.push({ status, at: timestamp, by: actor ? actor.name : 'System', note });
    this.saveAll(list);
    return entry;
  }

  /* ------------------------- automatic hooks ------------------------- */

  /** Called by Application.updateStage when an application is closed. */
  static onApplicationClosed(app, { actor = null } = {}) {
    if (!['Rejected', 'Withdrawn'].includes(app.stage)) return null;
    const apps = Application().getAll().filter(a => a.candidate_id === app.candidate_id);
    if (apps.some(a => !CLOSED_STAGES.includes(a.stage))) return null; // still in another process
    if (this.ineligibleReason(app.candidate_id)) return null;

    const list = this.getAll();
    const current = this.findCurrent(app.candidate_id, list);
    if (current) {
      // Back from a re-engagement that didn't work out
      if (current.status === 'Re-engaged') {
        return this.setStatus(current, 'Active', { actor, note: `${jobTitle(app.job_posting_id)}: ${app.stage}`, list });
      }
      return current;
    }
    const latest = this.findLatest(app.candidate_id, list);
    if (latest && latest.do_not_contact) return null; // asked not to be contacted
    return this.addEntry({ candidate_id: app.candidate_id, source: app.stage, source_application_id: app.id, actor });
  }

  /** Called by Application.createOrResubmit when a new application is created. */
  static onApplicationOpened(app, { actor = null } = {}) {
    const list = this.getAll();
    const current = this.findCurrent(app.candidate_id, list);
    if (!current || current.status !== 'Active') return null;
    current.reengaged_job_id = app.job_posting_id;
    return this.setStatus(current, 'Re-engaged', { actor, note: `Applied for ${jobTitle(app.job_posting_id)}`, list });
  }

  /** Adds everyone who should already be in the pool (e.g. after upgrading). */
  static sync({ actor = null } = {}) {
    const added = [];
    for (const c of Candidate().getAll()) {
      if (this.findCurrent(c.id)) continue;
      const apps = Application().getAll().filter(a => a.candidate_id === c.id)
        .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
      if (!apps.length || apps.some(a => !CLOSED_STAGES.includes(a.stage))) continue;
      const last = apps.find(a => ['Rejected', 'Withdrawn'].includes(a.stage));
      if (!last) continue;
      const e = this.onApplicationClosed(last, { actor });
      if (e) added.push(e.id);
    }
    return added;
  }

  /* ----------------------- recruiter actions ------------------------- */

  static add(candidateId, { note = null, actor = null } = {}) {
    const candidate = Candidate().getById(candidateId);
    if (!candidate) throw new PoolError(`Candidate ${candidateId} not found`, 404);
    const reason = this.ineligibleReason(candidateId);
    if (reason) throw new PoolError(reason, 409);
    if (note && note.length > MAX_NOTE) throw new PoolError(`Note must be ${MAX_NOTE} characters or fewer`);

    const list = this.getAll();
    const current = this.findCurrent(candidateId, list);
    if (current) throw new PoolError(`${candidate.full_name || candidateId} is already in the talent pool`, 409);
    // Adding by hand is a deliberate choice, so it clears an earlier "do not contact"
    return this.addEntry({ candidate_id: candidateId, source: 'Manual', note, actor });
  }

  static remove(id, { reason = null, do_not_contact = false, actor = null } = {}) {
    const list = this.getAll();
    const entry = list.find(e => e.id === id);
    if (!entry) throw new PoolError(`Talent pool entry ${id} not found`, 404);
    if (entry.status === 'Removed') throw new PoolError('This candidate was already removed from the talent pool', 409);
    entry.do_not_contact = Boolean(do_not_contact);
    entry.removed_reason = reason;
    this.setStatus(entry, 'Removed', { actor, note: reason, list });
    CandidateEvent.record({
      candidate_id: entry.candidate_id,
      type: 'talent_pool_removed',
      title: do_not_contact ? 'Removed from the talent pool (do not contact)' : 'Removed from the talent pool',
      details: reason,
      actor,
      related: { pool_id: entry.id }
    });
    return entry;
  }

  /* ----------------------------- listing ----------------------------- */

  static decorate(entry) {
    const c = Candidate().getById(entry.candidate_id);
    const apps = Application().getAll().filter(a => a.candidate_id === entry.candidate_id)
      .sort((a, b) => new Date(b.applied_at) - new Date(a.applied_at))
      .map(a => ({ id: a.id, job_posting_id: a.job_posting_id, job_title: jobTitle(a.job_posting_id), stage: a.stage, applied_at: a.applied_at }));
    return {
      ...entry,
      candidate: c ? {
        id: c.id,
        full_name: c.full_name,
        email: c.email,
        headline: c.headline,
        location: c.location,
        experience_years: c.total_experience_years || 0,
        education_level: c.highest_education ? c.highest_education.level : null,
        skills: (c.skills || []).map(s => s.name),
        tags: c.tags || []
      } : null,
      applications: apps
    };
  }

  /**
   * @param {{ status?: string, source?: string, search?: string, skill?: string }} filters
   */
  static list({ status = 'Active', source, search, skill } = {}) {
    let rows = this.getAll();
    if (status && status !== 'All') rows = rows.filter(e => e.status === status);
    if (source && source !== 'All') rows = rows.filter(e => e.source === source);
    rows = rows.map(e => this.decorate(e)).filter(e => e.candidate);
    if (skill) {
      const k = skill.trim().toLowerCase();
      rows = rows.filter(e => e.candidate.skills.some(s => s.toLowerCase() === k));
    }
    if (search && search.trim()) {
      const words = search.trim().toLowerCase().split(/\s+/);
      rows = rows.filter(e => {
        const hay = [e.candidate.full_name, e.candidate.email, e.candidate.headline, e.candidate.location, e.note,
          ...e.candidate.skills, ...e.candidate.tags, ...e.applications.map(a => a.job_title)].filter(Boolean).join(' ').toLowerCase();
        return words.every(w => hay.includes(w));
      });
    }
    return rows.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  }

  static getMetrics() {
    const all = this.getAll();
    const bySource = {};
    for (const e of all.filter(x => x.status !== 'Removed')) bySource[e.source] = (bySource[e.source] || 0) + 1;
    const matches = readCollection(MATCHES);
    return {
      active: all.filter(e => e.status === 'Active').length,
      reengaged: all.filter(e => e.status === 'Re-engaged').length,
      removed: all.filter(e => e.status === 'Removed').length,
      by_source: bySource,
      invited: matches.filter(m => m.status === 'Invited').length
    };
  }

  /* --------------------------- re-matching --------------------------- */

  static getMatches() {
    return readCollection(MATCHES);
  }

  static upsertMatch(jobId, candidateId, changes) {
    const list = this.getMatches();
    const timestamp = new Date().toISOString();
    let m = list.find(x => x.job_posting_id === jobId && x.candidate_id === candidateId);
    if (!m) {
      m = { id: nextId('TM', list), job_posting_id: jobId, candidate_id: candidateId, status: 'Suggested', first_suggested_at: timestamp };
      list.push(m);
    }
    Object.assign(m, changes, { updated_at: timestamp });
    writeCollection(MATCHES, list);
    return m;
  }

  /**
   * Scores active pool members against a job and saves the suggestions.
   * @param {{ min_score?: number, include_dismissed?: boolean, rescore?: boolean, actor?: object }} opts
   */
  static async rematch(jobId, { min_score = 0, include_dismissed = false, rescore = false } = {}) {
    const job = JobPosting().findById(jobId);
    if (!job) throw new PoolError(`Job posting ${jobId} not found`, 404);

    const apps = Application().getAll();
    const members = this.getAll().filter(e => e.status === 'Active');
    const suggestions = [];
    let alreadyApplied = 0;
    for (const entry of members) {
      if (apps.some(a => a.candidate_id === entry.candidate_id && a.job_posting_id === jobId)) { alreadyApplied++; continue; }
      const candidate = Candidate().getById(entry.candidate_id);
      if (!candidate) continue;
      const s = await MatchScore().getOrCompute(candidate, job, { resume: latestResume(candidate), force: rescore });
      const saved = this.getMatches().find(m => m.job_posting_id === jobId && m.candidate_id === candidate.id);
      const m = this.upsertMatch(jobId, candidate.id, { score: s.score, status: saved ? saved.status : 'Suggested' });
      suggestions.push({ entry, candidate, s, m });
    }

    // Remember when each member was last matched
    const list = this.getAll();
    const now = new Date().toISOString();
    for (const { entry } of suggestions) {
      const e = list.find(x => x.id === entry.id);
      if (e) e.last_matched_at = now;
    }
    if (suggestions.length) this.saveAll(list);

    const rows = suggestions
      .filter(x => x.s.score >= min_score)
      .filter(x => include_dismissed || x.m.status !== 'Dismissed')
      .sort((a, b) => b.s.score - a.s.score || b.s.weighted_skill_score - a.s.weighted_skill_score)
      .map(({ entry, s, m }) => ({
        match_id: m.id,
        status: m.status,
        dismissed_reason: m.dismissed_reason || null,
        pool_id: entry.id,
        pool_source: entry.source,
        ...this.decorate(entry).candidate,
        candidate_id: entry.candidate_id,
        past_applications: this.decorate(entry).applications,
        score: s.score,
        breakdown: {
          weighted_skill_score: s.weighted_skill_score,
          tfidf_similarity: s.tfidf_similarity,
          experience_score: s.experience_score,
          education_score: s.education_score
        },
        matched_skills: s.matched_skills,
        missing_skills: s.missing_skills,
        needs_review: s.warnings.length > 0,
        warnings: s.warnings
      }));

    return {
      job: { id: job.id, title: job.title, department: job.department, status: job.status, skills: job.skills || [] },
      can_invite: job.status !== 'Closed',
      pool_size: members.length,
      already_applied: alreadyApplied,
      min_score,
      suggestions: rows
    };
  }

  /** Puts a pool member forward for a job by creating an application for them. */
  static invite(jobId, candidateId, { actor = null } = {}) {
    const job = JobPosting().findById(jobId);
    if (!job) throw new PoolError(`Job posting ${jobId} not found`, 404);
    if (job.status === 'Closed') throw new PoolError(`${job.title} is closed and no longer accepts applications`, 409);
    const entry = this.findCurrent(candidateId);
    if (!entry || entry.status !== 'Active') throw new PoolError('Only active talent pool members can be invited', 409);
    if (Application().findByCandidateAndJob(candidateId, jobId)) throw new PoolError('This candidate already has an application for this job', 409);

    const candidate = Candidate().getById(candidateId);
    const saved = this.getMatches().find(m => m.job_posting_id === jobId && m.candidate_id === candidateId);
    const { application } = Application().createOrResubmit({
      candidate_id: candidateId,
      job_posting_id: jobId,
      resume_id: candidate.latest_resume_id || null,
      source: 'Talent Pool',
      actor
    });
    const m = this.upsertMatch(jobId, candidateId, { status: 'Invited', application_id: application.id, invited_by: actor ? actor.name : 'Recruiter' });
    CandidateEvent.record({
      candidate_id: candidateId,
      type: 'talent_pool_invited',
      title: `Re-matched from the talent pool to ${job.title}`,
      details: saved && saved.score !== undefined ? `Match score ${saved.score}` : null,
      actor,
      related: { pool_id: entry.id, application_id: application.id, job_posting_id: jobId }
    });
    return { match: m, application };
  }

  static dismiss(jobId, candidateId, { reason = null, actor = null } = {}) {
    const m = this.getMatches().find(x => x.job_posting_id === jobId && x.candidate_id === candidateId);
    if (!m) throw new PoolError('Run re-matching for this job first', 404);
    if (m.status === 'Invited') throw new PoolError('This candidate was already invited', 409);
    return this.upsertMatch(jobId, candidateId, { status: 'Dismissed', dismissed_reason: reason, dismissed_by: actor ? actor.name : 'Recruiter' });
  }

  /**
   * For each job still taking applications: how many pool members score at
   * least `min_score`, and the best three.
   */
  static async opportunities({ min_score = 70 } = {}) {
    const jobs = JobPosting().getAll().filter(j => j.status !== 'Closed');
    const out = [];
    for (const j of jobs) {
      const r = await this.rematch(j.id, { min_score });
      const fresh = r.suggestions.filter(s => s.status === 'Suggested');
      out.push({
        job: r.job,
        matches: fresh.length,
        top: fresh.slice(0, 3).map(s => ({ candidate_id: s.candidate_id, full_name: s.full_name, score: s.score }))
      });
    }
    return out.sort((a, b) => b.matches - a.matches);
  }

  /** F14 merge: the surviving profile keeps one pool entry and all suggestions. */
  static reassignCandidate(fromId, toId) {
    const list = this.getAll();
    const keep = this.findCurrent(toId, list);
    for (const e of list.filter(x => x.candidate_id === fromId)) {
      if (keep && e.status !== 'Removed') {
        e.status = 'Removed';
        e.removed_reason = `Merged into ${toId}`;
        e.history.push({ status: 'Removed', at: new Date().toISOString(), by: 'System', note: `Merged into ${toId}` });
      }
      e.candidate_id = toId;
    }
    this.saveAll(list);
    const all = this.getMatches();
    // Where both profiles had a suggestion for the same job, keep the surviving profile's
    const matches = all.filter(m => !(m.candidate_id === fromId && all.some(x => x.candidate_id === toId && x.job_posting_id === m.job_posting_id)));
    for (const m of matches) if (m.candidate_id === fromId) m.candidate_id = toId;
    writeCollection(MATCHES, matches);
  }
}

TalentPool.PoolError = PoolError;
TalentPool.STATUSES = STATUSES;
TalentPool.SOURCES = SOURCES;
TalentPool.MAX_NOTE = MAX_NOTE;
module.exports = TalentPool;
