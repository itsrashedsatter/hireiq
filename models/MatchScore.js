/**
 * F6 / F15: Model: MatchScore — saved F5 scores for a candidate against a job.
 *
 * Scoring calls the F5 engine, which can start a Python process, so results
 * are kept in data/match_scores.json. A score is reused only while both the
 * job (skills, level, description) and the candidate (skills, experience,
 * education, latest resume) are unchanged; any change gives a new
 * fingerprint and the pair is scored again.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const { nextId } = require('../config/ids');
const { readCollection, writeCollection } = require('../config/database');
const matcher = require('../services/candidateMatcher');

const COLLECTION = 'match_scores';

function round1(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

class MatchScore {
  static getAll() {
    return readCollection(COLLECTION);
  }

  static find(candidateId, jobPostingId) {
    return this.getAll().find(s => s.candidate_id === candidateId && s.job_posting_id === jobPostingId) || null;
  }

  /**
   * Returns the score for this candidate and job, computing it only when
   * something changed since the last time.
   * @param {object} candidate  F14 candidate record
   * @param {object} job        JobPosting.findById result (with skills)
   * @param {{ resume?: object, force?: boolean }} opts
   */
  static async getOrCompute(candidate, job, { resume = null, force = false } = {}) {
    const jobIn = matcher.jobInput(job);
    const candIn = matcher.candidateInput(candidate, resume);
    const fp = matcher.fingerprint(jobIn, candIn);
    const warnings = matcher.inputWarnings(jobIn, candIn);

    const cached = this.find(candidate.id, job.id);
    if (cached && cached.fingerprint === fp && !force) {
      return { ...cached, warnings, from_cache: true };
    }

    const result = await matcher.score(jobIn, candIn);
    const all = this.getAll();
    const idx = all.findIndex(s => s.candidate_id === candidate.id && s.job_posting_id === job.id);
    const record = {
      id: idx !== -1 ? all[idx].id : nextId('SCR', all),
      candidate_id: candidate.id,
      job_posting_id: job.id,
      fingerprint: fp,
      score: round1(result.score),
      weighted_skill_score: round1(result.weighted_skill_score),
      tfidf_similarity: round1(result.tfidf_similarity),
      experience_score: round1(result.experience_score),
      education_score: round1(result.education_score),
      matched_skills: result.matched_skills || [],
      missing_skills: result.missing_skills || [],
      engine: result.engine || 'unknown',
      evaluated_at: new Date().toISOString()
    };
    if (idx !== -1) all[idx] = record;
    else all.push(record);
    writeCollection(COLLECTION, all);
    return { ...record, warnings, from_cache: false };
  }

  /** Drop saved scores for a candidate (e.g. after a merge). */
  static forgetCandidate(candidateId) {
    const all = this.getAll();
    const kept = all.filter(s => s.candidate_id !== candidateId);
    if (kept.length !== all.length) writeCollection(COLLECTION, kept);
    return all.length - kept.length;
  }
}

module.exports = MatchScore;
