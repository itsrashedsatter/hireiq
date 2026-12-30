/**
 * F14: Candidate Profile, Search & History
 * Model: Application — one candidate applying to one job posting.
 *
 * This is a deliberately minimal shared model so candidate history works
 * now. F3 (Candidate Application Portal) and F8 (Pipeline / Kanban) are
 * expected to extend it: F8 owns the stage-transition rules, so this model
 * only checks that a stage name is valid and records every change.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const { nextId } = require('../config/ids');
const { readCollection, writeCollection } = require('../config/database');
const CandidateEvent = require('./CandidateEvent');

const COLLECTION = 'applications';
const STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected', 'Withdrawn'];
const CLOSED_STAGES = ['Hired', 'Rejected', 'Withdrawn'];

function jobInfo(jobPostingId) {
  const JobPosting = require('./JobPosting');
  const job = JobPosting.getAll().find(j => j.id === jobPostingId);
  return job ? { id: job.id, title: job.title, department: job.department, status: job.status, source: job.source } : null;
}

class Application {
  static getAll() {
    return readCollection(COLLECTION);
  }

  static nextId(apps) {
    // Counts up only, so a deleted or merged record's id is never reused
    return nextId('APP', apps);
  }

  static withJob(app) {
    return { ...app, job: jobInfo(app.job_posting_id), is_open: !CLOSED_STAGES.includes(app.stage) };
  }

  static findById(id) {
    const app = this.getAll().find(a => a.id === id);
    return app ? this.withJob(app) : null;
  }

  static getForCandidate(candidateId) {
    return this.getAll()
      .filter(a => a.candidate_id === candidateId)
      .sort((a, b) => new Date(b.applied_at) - new Date(a.applied_at))
      .map(a => this.withJob(a));
  }

  static findByCandidateAndJob(candidateId, jobPostingId) {
    return this.getAll().find(a => a.candidate_id === candidateId && a.job_posting_id === jobPostingId) || null;
  }

  /**
   * Creates an application, or — if the candidate already applied to this
   * job — attaches the new resume to the existing one.
   * @returns {{ application: object, created: boolean }}
   */
  static createOrResubmit({ candidate_id, job_posting_id, resume_id = null, source = null, actor = null, at = null }) {
    const apps = this.getAll();
    const job = jobInfo(job_posting_id);
    const timestamp = at || new Date().toISOString();
    const existing = apps.find(a => a.candidate_id === candidate_id && a.job_posting_id === job_posting_id);

    if (existing) {
      if (resume_id && existing.resume_id !== resume_id) {
        existing.resume_id = resume_id;
        existing.updated_at = timestamp;
        writeCollection(COLLECTION, apps);
        CandidateEvent.record({
          candidate_id,
          type: 'application_resubmitted',
          title: `Submitted an updated resume for ${job ? job.title : job_posting_id}`,
          actor,
          related: { application_id: existing.id, job_posting_id, resume_id },
          at: timestamp
        });
      }
      return { application: this.withJob(existing), created: false };
    }

    const application = {
      id: this.nextId(apps),
      candidate_id,
      job_posting_id,
      resume_id,
      stage: 'Applied',
      source: source || (job ? job.source : null) || 'Direct',
      applied_at: timestamp,
      updated_at: timestamp,
      stage_history: [{ stage: 'Applied', at: timestamp, by: actor ? actor.name : 'System' }]
    };
    apps.push(application);
    writeCollection(COLLECTION, apps);
    CandidateEvent.record({
      candidate_id,
      type: 'application_created',
      title: `Applied for ${job ? job.title : job_posting_id}`,
      details: job ? `${job.department} · source: ${application.source}` : null,
      actor,
      related: { application_id: application.id, job_posting_id, resume_id },
      at: timestamp
    });
    require('./TalentPool').onApplicationOpened(application, { actor }); // F15
    return { application: this.withJob(application), created: true };
  }

  static updateStage(id, stage, { actor = null, reason = null } = {}) {
    if (!STAGES.includes(stage)) {
      throw new Error(`Invalid stage. Must be one of: ${STAGES.join(', ')}`);
    }
    const apps = this.getAll();
    const app = apps.find(a => a.id === id);
    if (!app) return null;
    if (app.stage === stage) return this.withJob(app);

    const from = app.stage;
    const timestamp = new Date().toISOString();
    app.stage = stage;
    app.updated_at = timestamp;
    app.stage_history.push({ stage, at: timestamp, by: actor ? actor.name : 'System', reason: reason || null });
    writeCollection(COLLECTION, apps);

    const job = jobInfo(app.job_posting_id);
    CandidateEvent.record({
      candidate_id: app.candidate_id,
      type: 'stage_changed',
      title: `${job ? job.title : app.job_posting_id}: ${from} → ${stage}`,
      details: reason || null,
      actor,
      related: { application_id: app.id, job_posting_id: app.job_posting_id, from, to: stage }
    });
    if (CLOSED_STAGES.includes(stage)) require('./TalentPool').onApplicationClosed(app, { actor }); // F15
    return this.withJob(app);
  }

  /** F6: records how an application was shortlisted (auto or by hand, score, who, when). */
  static setShortlist(id, info) {
    const apps = this.getAll();
    const app = apps.find(a => a.id === id);
    if (!app) return null;
    app.shortlist = info;
    writeCollection(COLLECTION, apps);
    return this.withJob(app);
  }

  static reassign(fromCandidateId, toCandidateId) {
    const apps = this.getAll();
    let moved = 0;
    for (const a of apps.filter(x => x.candidate_id === fromCandidateId)) {
      const duplicate = apps.find(x => x.candidate_id === toCandidateId && x.job_posting_id === a.job_posting_id);
      if (duplicate) {
        // Same job on both profiles: keep the earlier application and fold
        // the other one's history into it.
        duplicate.stage_history = [...duplicate.stage_history, ...a.stage_history]
          .sort((p, q) => new Date(p.at) - new Date(q.at));
        if (new Date(a.applied_at) < new Date(duplicate.applied_at)) duplicate.applied_at = a.applied_at;
        a._remove = true;
      } else {
        a.candidate_id = toCandidateId;
      }
      moved++;
    }
    if (moved) writeCollection(COLLECTION, apps.filter(a => !a._remove));
    return moved;
  }

  static clearResume(resumeId) {
    const apps = this.getAll();
    let changed = false;
    for (const a of apps) {
      if (a.resume_id === resumeId) {
        a.resume_id = null;
        changed = true;
      }
    }
    if (changed) writeCollection(COLLECTION, apps);
  }
}

Application.STAGES = STAGES;
Application.CLOSED_STAGES = CLOSED_STAGES;

module.exports = Application;
