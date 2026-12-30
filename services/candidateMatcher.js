/**
 * F6 / F15: scores a candidate profile (F14) against a job posting (F2)
 * using the F5 match engine (services/aiClientService.js).
 *
 * F5 scores the sample applicants in data/parsed_resumes.json. This service
 * builds the same input from a real candidate profile and its latest parsed
 * resume (F4), so ranking (F6) and talent-pool re-matching (F15) use exactly
 * the same formula as F5:
 *   0.50 x weighted skills + 0.20 x TF-IDF similarity + 0.20 x experience + 0.10 x education
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const crypto = require('crypto');
const aiClientService = require('./aiClientService');

/** The job fields F5 needs. `job` comes from JobPosting.findById (includes skills). */
function jobInput(job) {
  return {
    title: job.title || '',
    department: job.department || '',
    experience_level: job.experience_level || 'Mid Level',
    description: job.description || '',
    skills: (job.skills || []).map(s => ({ skill_name: s.skill_name, weight: s.weight }))
  };
}

/** Education as one line of text, e.g. "Bachelors B.Sc. Computer Science and Engineering". */
function educationText(candidate) {
  const e = candidate.highest_education;
  if (!e) return '';
  return [e.level, e.degree, e.field].filter(Boolean).join(' ');
}

/**
 * The candidate fields F5 needs.
 * @param {object} candidate  F14 candidate record
 * @param {object|null} resume  latest F4 resume record (optional)
 */
function candidateInput(candidate, resume = null) {
  const skills = (candidate.skills || []).map(s => (typeof s === 'string' ? s : s.name)).filter(Boolean);
  const fromResume = resume && resume.parsed && resume.parsed.match_input ? resume.parsed.match_input.keywords_text : '';
  const resumeText = fromResume || [candidate.headline, candidate.summary, skills.join(', ')].filter(Boolean).join('. ');
  return {
    resume_text: resumeText,
    skills,
    experience_years: Number(candidate.total_experience_years) || 0,
    education: educationText(candidate)
  };
}

/** Same inputs give the same fingerprint, so an unchanged pair is not scored twice. */
function fingerprint(job, candidate) {
  return crypto.createHash('sha1').update(JSON.stringify({ job, candidate })).digest('hex');
}

/** Missing data that makes a score unreliable (shown as "needs review"). */
function inputWarnings(jobIn, candIn) {
  const warnings = [];
  if (!jobIn.skills.length) warnings.push('Job has no required skills');
  if (!candIn.skills.length) warnings.push('Candidate has no parsed skills');
  if (!candIn.resume_text) warnings.push('No resume text');
  return warnings;
}

/**
 * Runs the F5 engine (FastAPI → Python script → built-in JS fallback).
 * MATCH_ENGINE=js skips straight to the JS scorer (used by the tests, so
 * results do not depend on whether Python and scikit-learn are installed).
 */
async function score(jobIn, candIn) {
  if (process.env.MATCH_ENGINE === 'js') return aiClientService.computeJsFallback({ job: jobIn, candidate: candIn });
  return aiClientService.computeMatch(jobIn, candIn);
}

module.exports = { jobInput, candidateInput, fingerprint, inputWarnings, score };
