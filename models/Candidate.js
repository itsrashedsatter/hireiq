/**
 * F14: Candidate Profile, Search & History
 * Model: Candidate — one unified profile per person.
 *
 * Every parsed resume (F4) is linked to a candidate. A resume with the same
 * email or phone as an existing candidate is attached to that profile, so a
 * person who applies several times keeps one history. The profile's skills,
 * education and experience come from their most recent resume; fields a
 * recruiter edits by hand are "locked" and never overwritten by a re-parse.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const { nextId } = require('../config/ids');
const { readCollection, writeCollection } = require('../config/database');
const CandidateEvent = require('./CandidateEvent');
const Application = require('./Application');

const COLLECTION = 'candidates';

const CONTACT_FIELDS = ['full_name', 'email', 'phone', 'location', 'linkedin', 'github', 'portfolio'];
const EDITABLE_FIELDS = [...CONTACT_FIELDS, 'headline', 'summary'];
const EDUCATION_RANK = { Secondary: 1, 'Higher Secondary': 2, Diploma: 3, Bachelors: 4, Masters: 5, Doctorate: 6 };
const MAX_TAGS = 15;
const MAX_TAG_LENGTH = 30;

// Lazy to avoid a circular require (Resume -> Candidate -> Resume)
const ResumeModel = () => require('./Resume');

function normEmail(email) {
  return email ? String(email).trim().toLowerCase() : null;
}

function normPhone(phone) {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : null;
}

/** Every email this person has used (old resumes keep matching). */
function emailsOf(c) {
  return [c.email, ...(c.known_emails || [])].map(normEmail).filter(Boolean);
}

function rememberEmail(c, email) {
  const e = normEmail(email);
  if (!e) return;
  c.known_emails = [...new Set([...(c.known_emails || []), e])];
}

function firstName(name) {
  const n = normName(name);
  return n ? n.split(' ')[0] : null;
}

function normName(name) {
  return name ? String(name).toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim() : null;
}

/** The parts of a parsed resume (F4 schema v1) that make up a profile. */
function profileFromResume(resume) {
  const p = resume.parsed || {};
  const c = p.contact || {};
  const experience = p.experience || [];
  const current = experience.find(e => e.is_current) || experience[0];
  return {
    full_name: c.name || null,
    email: normEmail(c.email),
    phone: c.phone || null,
    location: c.location || null,
    linkedin: c.linkedin || null,
    github: c.github || null,
    portfolio: c.portfolio || null,
    headline: current && current.title ? `${current.title}${current.company ? ` at ${current.company}` : ''}` : null,
    summary: p.summary || null,
    skills: (p.skills || []).map(s => ({ name: s.name, category: s.category })),
    total_experience_years: p.total_experience_years || 0,
    highest_education: p.highest_education || null,
    education: p.education || [],
    experience: experience.map(e => ({
      title: e.title, company: e.company, start_date: e.start_date, end_date: e.end_date,
      is_current: e.is_current, duration_months: e.duration_months
    }))
  };
}

function applySnapshot(candidate, snapshot) {
  const locked = new Set(candidate.locked_fields || []);
  for (const [key, value] of Object.entries(snapshot)) {
    if (locked.has(key)) continue;
    // Never blank out contact details we already know
    if (CONTACT_FIELDS.includes(key) && !value && candidate[key]) continue;
    candidate[key] = value;
  }
}

function lastActivityMap() {
  const map = {};
  for (const e of CandidateEvent.getAll()) {
    if (!map[e.candidate_id] || e.at > map[e.candidate_id]) map[e.candidate_id] = e.at;
  }
  return map;
}

function toSummary(c, apps, lastActivity) {
  return {
    id: c.id,
    full_name: c.full_name,
    email: c.email,
    phone: c.phone,
    location: c.location,
    headline: c.headline,
    top_skills: (c.skills || []).slice(0, 6).map(s => s.name),
    skills_count: (c.skills || []).length,
    total_experience_years: c.total_experience_years || 0,
    highest_education: c.highest_education,
    tags: c.tags || [],
    resumes_count: (c.resume_ids || []).length,
    applications: apps.map(a => ({
      id: a.id,
      job_posting_id: a.job_posting_id,
      job_title: a.job ? a.job.title : a.job_posting_id,
      stage: a.stage
    })),
    created_at: c.created_at,
    last_activity_at: lastActivity || c.updated_at
  };
}

class Candidate {
  static getAll() {
    return readCollection(COLLECTION);
  }

  static saveAll(candidates) {
    writeCollection(COLLECTION, candidates);
  }

  static nextId(candidates) {
    // Counts up only, so a deleted or merged record's id is never reused
    return nextId('CAN', candidates);
  }

  static getById(id) {
    return this.getAll().find(c => c.id === id) || null;
  }

  /** Finds an existing candidate that is clearly the same person. */
  static findMatch(candidates, { email, phone, full_name: name }) {
    const e = normEmail(email);
    if (e) {
      const byEmail = candidates.find(c => emailsOf(c).includes(e));
      if (byEmail) return { candidate: byEmail, matched_by: 'email' };
    }
    // A phone number alone is not enough: families in Bangladesh often
    // share one number, so the first names must also agree (or be unknown).
    const p = normPhone(phone);
    if (p) {
      const first = firstName(name);
      const byPhone = candidates.find(c => normPhone(c.phone) === p
        && (!first || !firstName(c.full_name) || firstName(c.full_name) === first));
      if (byPhone) return { candidate: byPhone, matched_by: 'phone and first name' };
    }
    return null;
  }

  /** Another profile already using this email, if any. */
  static findByEmail(email, exceptId = null) {
    const e = normEmail(email);
    if (!e) return null;
    return this.getAll().find(c => c.id !== exceptId && emailsOf(c).includes(e)) || null;
  }

  /* ------------------------------------------------------------------ */
  /* Hooks called by the Resume model (F4)                               */
  /* ------------------------------------------------------------------ */

  /**
   * Attach a newly parsed resume to a candidate (creating one if needed)
   * and, if it was submitted for a job, create the application.
   * @returns {string} candidate id
   */
  static linkResume(resume, { actor = null, at = null } = {}) {
    const timestamp = at || resume.created_at || new Date().toISOString();
    const candidates = this.getAll();
    const snapshot = profileFromResume(resume);
    const match = this.findMatch(candidates, snapshot);
    let candidate;

    if (match) {
      candidate = match.candidate;
      if (!candidate.resume_ids.includes(resume.id)) candidate.resume_ids.push(resume.id);
      candidate.latest_resume_id = resume.id;
      rememberEmail(candidate, candidate.email);
      rememberEmail(candidate, snapshot.email);
      applySnapshot(candidate, snapshot);
      candidate.updated_at = timestamp;
      this.saveAll(candidates);
      CandidateEvent.record({
        candidate_id: candidate.id,
        type: 'resume_added',
        title: `New resume added: ${resume.original_filename}`,
        details: `Matched to this existing profile by ${match.matched_by}.`,
        actor,
        related: { resume_id: resume.id },
        at: timestamp
      });
    } else {
      candidate = {
        id: this.nextId(candidates),
        ...snapshot,
        tags: [],
        known_emails: snapshot.email ? [snapshot.email] : [],
        resume_ids: [resume.id],
        latest_resume_id: resume.id,
        locked_fields: [],
        created_at: timestamp,
        updated_at: timestamp
      };
      candidates.push(candidate);
      this.saveAll(candidates);
      CandidateEvent.record({
        candidate_id: candidate.id,
        type: 'profile_created',
        title: 'Candidate profile created',
        details: `From resume ${resume.original_filename}`,
        actor,
        related: { resume_id: resume.id },
        at: timestamp
      });
      CandidateEvent.record({
        candidate_id: candidate.id,
        type: 'resume_added',
        title: `Resume added: ${resume.original_filename}`,
        actor,
        related: { resume_id: resume.id },
        at: timestamp
      });
    }

    if (resume.job_posting_id) {
      Application.createOrResubmit({
        candidate_id: candidate.id,
        job_posting_id: resume.job_posting_id,
        resume_id: resume.id,
        actor,
        at: timestamp
      });
    }
    return candidate.id;
  }

  /** Refresh the profile after a resume was corrected or re-parsed. */
  static syncFromResume(resume, { actor = null, reason = 'Resume data updated' } = {}) {
    if (!resume.candidate_id) return null;
    const candidates = this.getAll();
    const candidate = candidates.find(c => c.id === resume.candidate_id);
    if (!candidate) return null;
    if (candidate.latest_resume_id === resume.id) {
      applySnapshot(candidate, profileFromResume(resume));
      candidate.updated_at = new Date().toISOString();
      this.saveAll(candidates);
    }
    CandidateEvent.record({
      candidate_id: candidate.id,
      type: 'resume_updated',
      title: `${reason}: ${resume.original_filename}`,
      actor,
      related: { resume_id: resume.id }
    });
    return candidate.id;
  }

  /** Called before a resume is deleted. The candidate and history stay. */
  static unlinkResume(resume, { actor = null } = {}) {
    if (!resume.candidate_id) return;
    const candidates = this.getAll();
    const candidate = candidates.find(c => c.id === resume.candidate_id);
    if (!candidate) return;

    candidate.resume_ids = candidate.resume_ids.filter(id => id !== resume.id);
    if (candidate.latest_resume_id === resume.id) {
      const remaining = ResumeModel().getAll()
        .filter(r => candidate.resume_ids.includes(r.id))
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      candidate.latest_resume_id = remaining.length ? remaining[0].id : null;
      if (remaining.length) applySnapshot(candidate, profileFromResume(remaining[0]));
    }
    candidate.updated_at = new Date().toISOString();
    this.saveAll(candidates);
    Application.clearResume(resume.id);
    CandidateEvent.record({
      candidate_id: candidate.id,
      type: 'resume_removed',
      title: `Resume removed: ${resume.original_filename}`,
      actor,
      related: { resume_id: resume.id }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Search                                                              */
  /* ------------------------------------------------------------------ */

  static search(filters = {}) {
    const {
      search, skills, min_experience, max_experience, education_level,
      location, tag, stage, job_posting_id, sort
    } = filters;
    let page = Math.max(1, parseInt(filters.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(filters.limit, 10) || 20));

    const appsByCandidate = {};
    for (const a of Application.getAll()) {
      (appsByCandidate[a.candidate_id] = appsByCandidate[a.candidate_id] || []).push(a);
    }
    const lastActivity = lastActivityMap();

    let results = this.getAll().map(c => ({ c, apps: appsByCandidate[c.id] || [], score: 0 }));

    if (skills) {
      const wanted = (Array.isArray(skills) ? skills : String(skills).split(','))
        .map(s => s.trim().toLowerCase()).filter(Boolean);
      results = results.filter(({ c }) => {
        const have = new Set((c.skills || []).map(s => s.name.toLowerCase()));
        return wanted.every(w => have.has(w));
      });
    }
    if (min_experience !== undefined && min_experience !== '' && !isNaN(parseFloat(min_experience))) {
      results = results.filter(({ c }) => (c.total_experience_years || 0) >= parseFloat(min_experience));
    }
    if (max_experience !== undefined && max_experience !== '' && !isNaN(parseFloat(max_experience))) {
      results = results.filter(({ c }) => (c.total_experience_years || 0) <= parseFloat(max_experience));
    }
    if (education_level && EDUCATION_RANK[education_level]) {
      const min = EDUCATION_RANK[education_level];
      results = results.filter(({ c }) => c.highest_education && (EDUCATION_RANK[c.highest_education.level] || 0) >= min);
    }
    if (location && location.trim()) {
      const l = location.trim().toLowerCase();
      results = results.filter(({ c }) => c.location && c.location.toLowerCase().includes(l));
    }
    if (tag && tag !== 'All') {
      const t = tag.toLowerCase();
      results = results.filter(({ c }) => (c.tags || []).some(x => x.toLowerCase() === t));
    }
    if (stage && stage !== 'All') {
      results = results.filter(({ apps }) => apps.some(a => a.stage === stage));
    }
    if (job_posting_id && job_posting_id !== 'All') {
      results = results.filter(({ apps }) => apps.some(a => a.job_posting_id === job_posting_id));
    }

    // Keyword search: every word must match somewhere; matches in the name,
    // skills and tags rank higher than matches in the rest of the profile.
    if (search && search.trim()) {
      const tokens = search.toLowerCase().split(/\s+/).filter(Boolean);
      results = results.filter(r => {
        const c = r.c;
        const fields = {
          strong: [c.full_name, c.email, ...(c.skills || []).map(s => s.name), ...(c.tags || [])],
          medium: [c.headline, ...(c.experience || []).flatMap(e => [e.title, e.company])],
          weak: [c.summary, c.location, c.phone, ...(c.education || []).flatMap(e => [e.degree, e.field, e.institution])]
        };
        const text = {};
        for (const k of Object.keys(fields)) text[k] = fields[k].filter(Boolean).join(' ').toLowerCase();
        let score = 0;
        for (const t of tokens) {
          if (text.strong.includes(t)) score += 3;
          else if (text.medium.includes(t)) score += 2;
          else if (text.weak.includes(t)) score += 1;
          else return false;
        }
        r.score = score;
        return true;
      });
    }

    const sortKey = sort || (search && search.trim() ? 'relevance' : 'recent');
    const activity = r => lastActivity[r.c.id] || r.c.updated_at || '';
    const sorters = {
      relevance: (a, b) => b.score - a.score || activity(b).localeCompare(activity(a)),
      recent: (a, b) => activity(b).localeCompare(activity(a)),
      experience: (a, b) => (b.c.total_experience_years || 0) - (a.c.total_experience_years || 0),
      name: (a, b) => (a.c.full_name || '').localeCompare(b.c.full_name || '')
    };
    results.sort(sorters[sortKey] || sorters.recent);

    const total = results.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    page = Math.min(page, pages); // asking past the last page shows the last page
    const slice = results.slice((page - 1) * limit, page * limit);
    return {
      data: slice.map(r => toSummary(r.c, r.apps.map(a => Application.withJob(a)), lastActivity[r.c.id])),
      total,
      page,
      pages,
      limit,
      sort: sortKey
    };
  }

  /* ------------------------------------------------------------------ */
  /* Profile                                                             */
  /* ------------------------------------------------------------------ */

  static getProfile(id) {
    const c = this.getById(id);
    if (!c) return null;
    const resumes = ResumeModel().getAll()
      .filter(r => c.resume_ids.includes(r.id))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map(r => ({
        id: r.id,
        original_filename: r.original_filename,
        file_type: r.file_type,
        job_posting_id: r.job_posting_id,
        status: r.status,
        confidence: r.parsed.confidence ? r.parsed.confidence.overall : 0,
        is_latest: r.id === c.latest_resume_id,
        created_at: r.created_at
      }));
    const applications = Application.getForCandidate(id);
    const timeline = CandidateEvent.getForCandidate(id);
    return {
      ...c,
      resumes,
      applications,
      timeline,
      talent_pool: require('./TalentPool').getForCandidate(id), // F15
      stats: {
        resumes: resumes.length,
        applications: applications.length,
        open_applications: applications.filter(a => a.is_open).length,
        hired: applications.some(a => a.stage === 'Hired'),
        first_seen: c.created_at,
        last_activity_at: timeline.length ? timeline[0].at : c.updated_at
      }
    };
  }

  static update(id, changes, { actor = null } = {}) {
    const candidates = this.getAll();
    const c = candidates.find(x => x.id === id);
    if (!c) return null;

    const changedFields = [];
    for (const key of EDITABLE_FIELDS) {
      if (changes[key] === undefined) continue;
      let value = changes[key] === null ? null : String(changes[key]).trim() || null;
      if (key === 'email') value = normEmail(value);
      if (value !== c[key]) {
        if (key === 'email') rememberEmail(c, value);
        c[key] = value;
        changedFields.push(key);
        if (!c.locked_fields.includes(key)) c.locked_fields.push(key);
      }
    }

    let tagsChanged = false;
    if (Array.isArray(changes.tags)) {
      // Reuse the spelling another profile already has ("referral" -> "Referral"),
      // so one tag never shows up as two filters
      const known = {};
      for (const other of candidates) {
        if (other.id === id) continue;
        for (const t of other.tags || []) if (!known[t.toLowerCase()]) known[t.toLowerCase()] = t;
      }
      const seen = new Set();
      const tags = changes.tags
        .map(t => String(t).trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH))
        .map(t => known[t.toLowerCase()] || t)
        .filter(t => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()))
        .slice(0, MAX_TAGS);
      if (JSON.stringify(tags) !== JSON.stringify(c.tags || [])) {
        c.tags = tags;
        tagsChanged = true;
      }
    }

    if (!changedFields.length && !tagsChanged) return this.getProfile(id);
    c.updated_at = new Date().toISOString();
    this.saveAll(candidates);

    if (changedFields.length) {
      CandidateEvent.record({
        candidate_id: id,
        type: 'profile_updated',
        title: 'Profile edited',
        details: `Changed: ${changedFields.map(f => f.replace('_', ' ')).join(', ')}`,
        actor,
        related: { fields: changedFields }
      });
    }
    if (tagsChanged) {
      CandidateEvent.record({
        candidate_id: id,
        type: 'tags_updated',
        title: c.tags.length ? `Tags: ${c.tags.join(', ')}` : 'All tags removed',
        actor,
        related: { tags: c.tags }
      });
    }
    return this.getProfile(id);
  }

  /** Clear the manual lock on fields so they follow the latest resume again. */
  static unlockFields(id, fields, { actor = null } = {}) {
    const candidates = this.getAll();
    const c = candidates.find(x => x.id === id);
    if (!c) return null;
    c.locked_fields = c.locked_fields.filter(f => !fields.includes(f));
    const latest = ResumeModel().getAll().find(r => r.id === c.latest_resume_id);
    if (latest) applySnapshot(c, profileFromResume(latest));
    c.updated_at = new Date().toISOString();
    this.saveAll(candidates);
    CandidateEvent.record({
      candidate_id: id,
      type: 'profile_updated',
      title: 'Restored fields from latest resume',
      details: fields.join(', '),
      actor
    });
    return this.getProfile(id);
  }

  /* ------------------------------------------------------------------ */
  /* Duplicates & merge                                                  */
  /* ------------------------------------------------------------------ */

  /** Profiles that might be the same person (same name, phone or LinkedIn). */
  static findPossibleDuplicates(id) {
    const all = this.getAll();
    const c = all.find(x => x.id === id);
    if (!c) return null;
    return all
      .filter(o => o.id !== c.id)
      .map(o => {
        const reasons = [];
        if (normName(o.full_name) && normName(o.full_name) === normName(c.full_name)) reasons.push('same name');
        if (normPhone(o.phone) && normPhone(o.phone) === normPhone(c.phone)) reasons.push('same phone');
        if (o.linkedin && c.linkedin && o.linkedin.toLowerCase() === c.linkedin.toLowerCase()) reasons.push('same LinkedIn');
        return { id: o.id, full_name: o.full_name, email: o.email, headline: o.headline, reasons };
      })
      .filter(o => o.reasons.length);
  }

  /** Move everything from `sourceId` into `targetId` and delete the source. */
  static merge(targetId, sourceId, { actor = null } = {}) {
    if (targetId === sourceId) throw new Error('A profile cannot be merged into itself');
    const candidates = this.getAll();
    const target = candidates.find(c => c.id === targetId);
    const source = candidates.find(c => c.id === sourceId);
    if (!target || !source) return null;

    // Resumes
    const Resume = ResumeModel();
    Resume.reassignCandidate(sourceId, targetId);
    target.resume_ids = [...new Set([...target.resume_ids, ...source.resume_ids])];
    const latest = Resume.getAll()
      .filter(r => target.resume_ids.includes(r.id))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
    if (latest) {
      target.latest_resume_id = latest.id;
      applySnapshot(target, profileFromResume(latest));
    }
    // Keep any contact details only the source had
    for (const f of CONTACT_FIELDS) if (!target[f] && source[f]) target[f] = source[f];
    target.tags = [...new Set([...(target.tags || []), ...(source.tags || [])])].slice(0, MAX_TAGS);
    target.known_emails = [...new Set([...emailsOf(target), ...emailsOf(source)])];
    target.locked_fields = [...new Set([...(target.locked_fields || []), ...(source.locked_fields || [])])];
    if (new Date(source.created_at) < new Date(target.created_at)) target.created_at = source.created_at;
    target.updated_at = new Date().toISOString();

    this.saveAll(candidates.filter(c => c.id !== sourceId));
    Application.reassign(sourceId, targetId);
    CandidateEvent.reassign(sourceId, targetId);
    require('./Note').reassignCandidate(sourceId, targetId); // F16: notes follow the merge
    require('./TalentPool').reassignCandidate(sourceId, targetId); // F15: talent pool follows the merge
    require('./MatchScore').forgetCandidate(sourceId); // F6/F15: old scores belong to the removed profile
    CandidateEvent.record({
      candidate_id: targetId,
      type: 'profiles_merged',
      title: `Merged duplicate profile ${sourceId}`,
      details: `${source.full_name || 'Unnamed'}${source.email ? ` (${source.email})` : ''}`,
      actor,
      related: { merged_candidate_id: sourceId }
    });
    return this.getProfile(targetId);
  }

  /* ------------------------------------------------------------------ */
  /* Metrics & filter options                                            */
  /* ------------------------------------------------------------------ */

  static getSummaryMetrics() {
    const candidates = this.getAll();
    const apps = Application.getAll();
    const appsPer = {};
    for (const a of apps) appsPer[a.candidate_id] = (appsPer[a.candidate_id] || 0) + 1;

    // Tags typed with different capitals count as one tag (shown with the most used spelling)
    const countIgnoringCase = list => {
      const groups = {};
      for (const v of list) {
        const key = v.toLowerCase();
        const g = (groups[key] = groups[key] || { count: 0, spellings: {} });
        g.count++;
        g.spellings[v] = (g.spellings[v] || 0) + 1;
      }
      return Object.values(groups)
        .map(g => ({ name: Object.entries(g.spellings).sort((a, b) => b[1] - a[1])[0][0], count: g.count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    };

    const count = list => {
      const m = {};
      for (const v of list) if (v) m[v] = (m[v] || 0) + 1;
      return Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, n]) => ({ name, count: n }));
    };

    const byStage = {};
    for (const s of Application.STAGES) byStage[s] = 0;
    for (const a of apps) byStage[a.stage] = (byStage[a.stage] || 0) + 1;

    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return {
      total_candidates: candidates.length,
      new_last_30_days: candidates.filter(c => new Date(c.created_at).getTime() >= thirtyDaysAgo).length,
      repeat_applicants: candidates.filter(c => (appsPer[c.id] || 0) > 1 || (c.resume_ids || []).length > 1).length,
      total_applications: apps.length,
      open_applications: apps.filter(a => !Application.CLOSED_STAGES.includes(a.stage)).length,
      applications_by_stage: byStage,
      top_skills: count(candidates.flatMap(c => (c.skills || []).map(s => s.name))).slice(0, 15),
      tags: countIgnoringCase(candidates.flatMap(c => c.tags || [])),
      locations: count(candidates.map(c => c.location)).slice(0, 15),
      education_levels: Object.keys(EDUCATION_RANK)
    };
  }
}

Candidate.EDITABLE_FIELDS = EDITABLE_FIELDS;
Candidate.EDUCATION_LEVELS = Object.keys(EDUCATION_RANK);
Candidate.MAX_TAGS = MAX_TAGS;

module.exports = Candidate;
