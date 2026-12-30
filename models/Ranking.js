/**
 * F6: Candidate Ranking & Auto-Shortlisting
 * Model: Ranking — ranks a job's applicants by their F5 match score and
 * shortlists the ones above the job's threshold.
 *
 * "Shortlisting" moves an application from Applied to Screening (the F14
 * stage list, later owned by F8's Kanban board) and stamps it with how it
 * was shortlisted, by whom and at what score.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const { readCollection, writeCollection } = require('../config/database');
const JobPosting = require('./JobPosting');
const Application = require('./Application');
const Candidate = require('./Candidate');
const MatchScore = require('./MatchScore');

const RULES = 'shortlist_rules';
const DEFAULT_RULE = { threshold: 70, max_shortlist: null, notify_candidates: false };
const BULK_ACTIONS = ['shortlist', 'reject'];

class RankingError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function latestResume(candidate) {
  if (!candidate || !candidate.latest_resume_id) return null;
  return readCollection('resumes').find(r => r.id === candidate.latest_resume_id) || null;
}

/** An application counts as shortlisted while it is past Applied and still open. */
function isShortlisted(app) {
  return Boolean(app.shortlist) && !['Applied', 'Rejected', 'Withdrawn'].includes(app.stage);
}

class Ranking {
  /* ------------------------------ rules ------------------------------ */

  static getRule(jobPostingId) {
    const saved = readCollection(RULES).find(r => r.job_posting_id === jobPostingId);
    return { job_posting_id: jobPostingId, ...DEFAULT_RULE, ...(saved || {}), is_default: !saved };
  }

  static saveRule(jobPostingId, { threshold, max_shortlist, notify_candidates }, { actor = null } = {}) {
    const rules = readCollection(RULES);
    const current = this.getRule(jobPostingId);
    const rule = {
      job_posting_id: jobPostingId,
      threshold: threshold !== undefined ? Number(threshold) : current.threshold,
      max_shortlist: max_shortlist !== undefined ? (max_shortlist === null ? null : Number(max_shortlist)) : current.max_shortlist,
      notify_candidates: notify_candidates !== undefined ? Boolean(notify_candidates) : current.notify_candidates,
      updated_by: actor ? actor.name : 'Recruiter',
      updated_at: new Date().toISOString()
    };
    const idx = rules.findIndex(r => r.job_posting_id === jobPostingId);
    if (idx !== -1) rules[idx] = rule;
    else rules.push(rule);
    writeCollection(RULES, rules);
    return { ...rule, is_default: false };
  }

  /* ----------------------------- ranking ----------------------------- */

  /** Jobs with how many applicants each has, for the job picker. */
  static listJobs() {
    const apps = Application.getAll();
    return JobPosting.getAll().map(j => {
      const mine = apps.filter(a => a.job_posting_id === j.id);
      return {
        id: j.id,
        title: j.title,
        department: j.department,
        status: j.status,
        applicants: mine.length,
        open_applicants: mine.filter(a => !['Hired', 'Rejected', 'Withdrawn'].includes(a.stage)).length,
        shortlisted: mine.filter(isShortlisted).length
      };
    }).sort((a, b) => b.open_applicants - a.open_applicants || a.id.localeCompare(b.id));
  }

  /**
   * Scores every applicant for a job and returns them best first.
   * @param {string} jobPostingId
   * @param {{ include_closed?: boolean, rescore?: boolean }} opts
   */
  static async rankJob(jobPostingId, { include_closed = false, rescore = false } = {}) {
    const job = JobPosting.findById(jobPostingId);
    if (!job) throw new RankingError(`Job posting ${jobPostingId} not found`, 404);
    const rule = this.getRule(jobPostingId);

    const apps = Application.getAll().filter(a => a.job_posting_id === jobPostingId);
    const rows = [];
    for (const app of apps) {
      const isOpen = !['Hired', 'Rejected', 'Withdrawn'].includes(app.stage);
      if (!isOpen && !include_closed) continue;
      const candidate = Candidate.getById(app.candidate_id);
      if (!candidate) continue;
      // Sequential on purpose: each score is written to the same JSON file
      const s = await MatchScore.getOrCompute(candidate, job, { resume: latestResume(candidate), force: rescore });
      rows.push({
        application_id: app.id,
        candidate_id: candidate.id,
        candidate_name: candidate.full_name || 'Unnamed candidate',
        email: candidate.email || null,
        headline: candidate.headline || null,
        location: candidate.location || null,
        experience_years: candidate.total_experience_years || 0,
        education_level: candidate.highest_education ? candidate.highest_education.level : null,
        stage: app.stage,
        is_open: isOpen,
        applied_at: app.applied_at,
        shortlisted: isShortlisted(app),
        shortlist: app.shortlist || null,
        score: s.score,
        breakdown: {
          weighted_skill_score: s.weighted_skill_score,
          tfidf_similarity: s.tfidf_similarity,
          experience_score: s.experience_score,
          education_score: s.education_score
        },
        matched_skills: s.matched_skills,
        missing_skills: s.missing_skills,
        warnings: s.warnings.filter(w => w !== 'Job has no required skills'),
        engine: s.engine,
        evaluated_at: s.evaluated_at
      });
    }

    // Best score first; ties go to stronger skills, then experience, then whoever applied first
    rows.sort((a, b) =>
      b.score - a.score ||
      b.breakdown.weighted_skill_score - a.breakdown.weighted_skill_score ||
      b.breakdown.experience_score - a.breakdown.experience_score ||
      new Date(a.applied_at) - new Date(b.applied_at)
    );
    // Equal scores share a rank (1, 2, 2, 4)
    rows.forEach((r, i) => {
      r.rank = i > 0 && r.score === rows[i - 1].score ? rows[i - 1].rank : i + 1;
      r.needs_review = r.warnings.length > 0;
      r.above_threshold = r.score >= rule.threshold;
    });

    const warnings = [];
    if (!(job.skills || []).length) warnings.push('This job has no required skills, so every score is unreliable. Add weighted skills to the job posting (F2) first.');
    if (job.status === 'Closed') warnings.push('This job is closed. You can still rank and shortlist its applicants.');

    const scores = rows.map(r => r.score);
    return {
      job: { id: job.id, title: job.title, department: job.department, status: job.status, experience_level: job.experience_level, skills: job.skills || [] },
      rule,
      warnings,
      ranked: rows,
      stats: {
        ranked: rows.length,
        average_score: scores.length ? Math.round((scores.reduce((s, x) => s + x, 0) / scores.length) * 10) / 10 : 0,
        top_score: scores.length ? Math.max(...scores) : 0,
        above_threshold: rows.filter(r => r.above_threshold).length,
        shortlisted: rows.filter(r => r.shortlisted).length,
        needs_review: rows.filter(r => r.needs_review).length
      }
    };
  }

  /* -------------------------- shortlisting --------------------------- */

  static shortlistOne(applicationId, { actor = null, method = 'manual', score = null, threshold = null } = {}) {
    const reason = method === 'auto'
      ? `Auto-shortlisted: match score ${score} (threshold ${threshold})`
      : `Shortlisted by ${actor ? actor.name : 'Recruiter'}${score !== null ? ` (match score ${score})` : ''}`;
    Application.updateStage(applicationId, 'Screening', { actor, reason });
    return Application.setShortlist(applicationId, {
      method,
      score,
      threshold,
      by: actor ? actor.name : 'Recruiter',
      at: new Date().toISOString()
    });
  }

  static async notify(rows, job) {
    // F13 integration: Mehrab's email engine has a ready-made shortlist template
    const emailService = require('../services/emailService');
    let sent = 0;
    for (const r of rows) {
      if (!r.email) continue;
      try {
        await emailService.triggerShortlisted({ email: r.email, name: r.candidate_name, job_title: job.title, match_score: String(r.score) });
        sent++;
      } catch (_) { /* a bad address must not undo the shortlist */ }
    }
    return sent;
  }

  /**
   * Shortlists Applied candidates whose score is at or above the threshold,
   * best first, up to the job's maximum shortlist size.
   * @param {{ preview?: boolean, threshold?: number, max_shortlist?: number|null, notify?: boolean, actor?: object }} opts
   */
  static async autoShortlist(jobPostingId, { preview = false, threshold, max_shortlist, notify, actor = null } = {}) {
    const result = await this.rankJob(jobPostingId);
    if (!result.job.skills.length) {
      throw new RankingError('Add required skills to this job posting before auto-shortlisting; without them every applicant scores 100 on skills.');
    }
    const rule = result.rule;
    const t = threshold !== undefined ? Number(threshold) : rule.threshold;
    const max = max_shortlist !== undefined ? max_shortlist : rule.max_shortlist;
    const sendEmail = notify !== undefined ? Boolean(notify) : rule.notify_candidates;

    const alreadyShortlisted = result.ranked.filter(r => r.shortlisted).length;
    const waiting = result.ranked.filter(r => r.stage === 'Applied');
    const eligible = waiting.filter(r => r.score >= t && !r.needs_review);
    const room = max === null || max === undefined ? Infinity : Math.max(0, Number(max) - alreadyShortlisted);
    const picks = eligible.slice(0, room);

    const summary = row => ({ application_id: row.application_id, candidate_id: row.candidate_id, candidate_name: row.candidate_name, score: row.score, rank: row.rank });
    const out = {
      preview,
      threshold: t,
      max_shortlist: max === undefined ? null : max,
      already_shortlisted: alreadyShortlisted,
      shortlisted: picks.map(summary),
      skipped: {
        over_limit: eligible.slice(picks.length).map(summary),
        needs_review: waiting.filter(r => r.score >= t && r.needs_review).map(row => ({ ...summary(row), warnings: row.warnings })),
        below_threshold: waiting.filter(r => r.score < t).map(summary)
      },
      notified: 0
    };
    if (preview || !picks.length) return out;

    for (const p of picks) {
      this.shortlistOne(p.application_id, { actor, method: 'auto', score: p.score, threshold: t });
    }
    if (sendEmail) out.notified = await this.notify(picks.map(p => result.ranked.find(r => r.application_id === p.application_id)), result.job);
    return out;
  }

  /**
   * Same action for several applicants at once.
   * @param {{ application_ids: string[], action: 'shortlist'|'reject', reason?: string, notify?: boolean, actor?: object }} opts
   */
  static async bulkAction(jobPostingId, { application_ids, action, reason = null, notify = false, actor = null }) {
    if (!BULK_ACTIONS.includes(action)) throw new RankingError(`Action must be one of: ${BULK_ACTIONS.join(', ')}`);
    const job = JobPosting.findById(jobPostingId);
    if (!job) throw new RankingError(`Job posting ${jobPostingId} not found`, 404);

    const ids = [...new Set(application_ids)];
    const updated = [];
    const skipped = [];
    const needScores = action === 'shortlist' ? (await this.rankJob(jobPostingId)).ranked : [];

    for (const id of ids) {
      const app = Application.getAll().find(a => a.id === id);
      if (!app || app.job_posting_id !== jobPostingId) {
        skipped.push({ application_id: id, reason: 'Not an application for this job' });
        continue;
      }
      if (action === 'shortlist') {
        if (app.stage !== 'Applied') {
          skipped.push({ application_id: id, reason: `Already in ${app.stage}` });
          continue;
        }
        const row = needScores.find(r => r.application_id === id);
        this.shortlistOne(id, { actor, method: 'manual', score: row ? row.score : null });
        updated.push({ application_id: id, stage: 'Screening' });
      } else {
        if (['Hired', 'Rejected', 'Withdrawn'].includes(app.stage)) {
          skipped.push({ application_id: id, reason: `Already ${app.stage}` });
          continue;
        }
        Application.updateStage(id, 'Rejected', { actor, reason: reason || 'Not shortlisted after ranking' });
        updated.push({ application_id: id, stage: 'Rejected' });
      }
    }

    let notified = 0;
    if (action === 'shortlist' && notify && updated.length) {
      notified = await this.notify(needScores.filter(r => updated.some(u => u.application_id === r.application_id)), job);
    }
    return { action, updated, skipped, notified };
  }
}

Ranking.RankingError = RankingError;
Ranking.BULK_ACTIONS = BULK_ACTIONS;
Ranking.DEFAULT_RULE = DEFAULT_RULE;
module.exports = Ranking;
