const { readCollection, writeCollection } = require('../config/database');
const JobPosting = require('./JobPosting');
const aiClientService = require('../services/aiClientService');

class JobMatchResult {
  static getAll() {
    return readCollection('job_match_results');
  }

  static getParsedResumes(jobPostingId = null) {
    const resumes = readCollection('parsed_resumes');
    const results = this.getAll();
    const filtered = jobPostingId && jobPostingId !== 'All'
      ? resumes.filter(r => r.job_posting_id === jobPostingId)
      : resumes;

    return filtered.map(r => {
      const existing = results.find(
        m => m.application_id === r.application_id && m.job_posting_id === r.job_posting_id
      );
      return {
        ...r,
        latest_match: existing || null
      };
    });
  }

  static getById(id) {
    return this.getAll().find(m => m.id === id) || null;
  }

  static findWithFilters({ job_posting_id, min_score, search } = {}) {
    let results = [...this.getAll()];

    if (job_posting_id && job_posting_id !== 'All') {
      results = results.filter(r => r.job_posting_id === job_posting_id);
    }

    if (min_score !== undefined && min_score !== '' && !Number.isNaN(Number(min_score))) {
      const threshold = Number(min_score);
      results = results.filter(r => Number(r.score) >= threshold);
    }

    if (search && search.trim() !== '') {
      const q = search.trim().toLowerCase();
      results = results.filter(r => {
        const matchedNames = (r.matched_skills || []).map(s => s.skill_name.toLowerCase());
        const missingNames = (r.missing_skills || []).map(s => s.skill_name.toLowerCase());
        return (
          (r.id && r.id.toLowerCase().includes(q)) ||
          (r.candidate_name && r.candidate_name.toLowerCase().includes(q)) ||
          (r.job_title && r.job_title.toLowerCase().includes(q)) ||
          (r.application_id && r.application_id.toLowerCase().includes(q)) ||
          matchedNames.some(s => s.includes(q)) ||
          missingNames.some(s => s.includes(q))
        );
      });
    }

    // Highest match score first, then newest
    results.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return new Date(b.evaluated_at || 0) - new Date(a.evaluated_at || 0);
    });

    return results;
  }

  static getSummaryMetrics() {
    const results = this.getAll();
    if (results.length === 0) {
      return {
        total_evaluated: 0,
        average_score: 0,
        strong_matches: 0,
        moderate_matches: 0,
        low_matches: 0,
        top_score: 0
      };
    }

    let sum = 0;
    let strong = 0;
    let moderate = 0;
    let low = 0;
    let top = 0;

    for (const r of results) {
      const s = Number(r.score) || 0;
      sum += s;
      if (s > top) top = s;
      if (s >= 75) strong++;
      else if (s >= 50) moderate++;
      else low++;
    }

    return {
      total_evaluated: results.length,
      average_score: Number((sum / results.length).toFixed(1)),
      strong_matches: strong,
      moderate_matches: moderate,
      low_matches: low,
      top_score: top
    };
  }

  static _generateNextId(results) {
    let maxNum = 1000;
    for (const r of results) {
      const m = /^MTH-(\d+)$/i.exec(r.id || '');
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return `MTH-${maxNum + 1}`;
  }

  static async evaluate({ application_id, job_posting_id, custom_resume }) {
    let candidateData;
    let targetJobId = job_posting_id;

    if (application_id) {
      const resumes = readCollection('parsed_resumes');
      const found = resumes.find(r => r.application_id === application_id);
      if (!found) {
        throw new Error(`Parsed resume for application ${application_id} not found`);
      }
      candidateData = found;
      if (!targetJobId) {
        targetJobId = found.job_posting_id;
      }
    } else if (custom_resume) {
      candidateData = {
        application_id: custom_resume.application_id || `CUSTOM-${Date.now()}`,
        candidate_name: (custom_resume.candidate_name || 'Custom Candidate').trim(),
        candidate_email: (custom_resume.candidate_email || 'custom@candidate.test').trim(),
        experience_years: Number(custom_resume.experience_years || 0),
        education: (custom_resume.education || '').trim(),
        skills: Array.isArray(custom_resume.skills)
          ? custom_resume.skills
          : String(custom_resume.skills || '').split(',').map(s => s.trim()).filter(Boolean),
        resume_text: (custom_resume.resume_text || '').trim()
      };
    } else {
      throw new Error('Either application_id or custom_resume is required');
    }

    if (!targetJobId) {
      throw new Error('job_posting_id is required');
    }

    const job = JobPosting.findById(targetJobId);
    if (!job) {
      throw new Error(`Job posting ${targetJobId} not found`);
    }

    const aiResult = await aiClientService.computeMatch(
      {
        title: job.title,
        department: job.department,
        experience_level: job.experience_level,
        description: job.description,
        skills: job.skills || []
      },
      {
        resume_text: candidateData.resume_text,
        skills: candidateData.skills || [],
        experience_years: candidateData.experience_years || 0,
        education: candidateData.education || ''
      }
    );

    const allResults = this.getAll();
    const existingIdx = allResults.findIndex(
      r => r.application_id === candidateData.application_id && r.job_posting_id === job.id
    );

    const timestamp = new Date().toISOString();
    const record = {
      id: existingIdx !== -1 ? allResults[existingIdx].id : this._generateNextId(allResults),
      application_id: candidateData.application_id,
      job_posting_id: job.id,
      job_title: job.title,
      candidate_name: candidateData.candidate_name,
      candidate_email: candidateData.candidate_email,
      experience_years: candidateData.experience_years || 0,
      education: candidateData.education || 'Not specified',
      resume_text: candidateData.resume_text,
      ...aiResult,
      evaluated_at: timestamp
    };

    if (existingIdx !== -1) {
      allResults[existingIdx] = record;
    } else {
      allResults.push(record);
    }

    writeCollection('job_match_results', allResults);
    return record;
  }

  static async evaluateAllForJob(jobPostingId) {
    const job = JobPosting.findById(jobPostingId);
    if (!job) {
      throw new Error(`Job posting ${jobPostingId} not found`);
    }

    const resumes = readCollection('parsed_resumes').filter(r => r.job_posting_id === jobPostingId);
    const evaluated = [];

    for (const resume of resumes) {
      const result = await this.evaluate({
        application_id: resume.application_id,
        job_posting_id: jobPostingId
      });
      evaluated.push(result);
    }

    return evaluated;
  }

  static delete(id) {
    let allResults = this.getAll();
    const initialLen = allResults.length;
    allResults = allResults.filter(r => r.id !== id);
    if (allResults.length === initialLen) return false;
    writeCollection('job_match_results', allResults);
    return true;
  }
}

module.exports = JobMatchResult;
