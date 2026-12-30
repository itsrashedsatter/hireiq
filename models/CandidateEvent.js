/**
 * F14: Candidate Profile, Search & History
 * Model: CandidateEvent — the timeline of everything that happened to a
 * candidate (resumes, applications, stage changes, profile edits, notes).
 *
 * Other features can record their own events with CandidateEvent.record().
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const { nextId } = require('../config/ids');
const { readCollection, writeCollection } = require('../config/database');

const COLLECTION = 'candidate_events';

const EVENT_TYPES = [
  'profile_created',
  'resume_added',
  'resume_updated',
  'resume_removed',
  'application_created',
  'application_resubmitted',
  'stage_changed',
  'profile_updated',
  'tags_updated',
  'profiles_merged',
  'note_added',
  'talent_pool_added',
  'talent_pool_removed',
  'talent_pool_invited'
];

class CandidateEvent {
  static getAll() {
    return readCollection(COLLECTION);
  }

  static nextId(events) {
    // Counts up only, so a deleted or merged record's id is never reused
    return nextId('EVT', events);
  }

  /**
   * @param {object} e { candidate_id, type, title, details?, actor?, related?, at? }
   */
  static record({ candidate_id, type, title, details = null, actor = null, related = {}, at = null }) {
    if (!EVENT_TYPES.includes(type)) throw new Error(`Unknown event type: ${type}`);
    const events = this.getAll();
    const event = {
      id: this.nextId(events),
      candidate_id,
      type,
      title,
      details,
      actor: actor ? { id: actor.id || null, name: actor.name || 'Recruiter' } : { id: null, name: 'System' },
      related,
      at: at || new Date().toISOString()
    };
    events.push(event);
    writeCollection(COLLECTION, events);
    return event;
  }

  static getForCandidate(candidateId, { type } = {}) {
    let events = this.getAll().filter(e => e.candidate_id === candidateId);
    if (type && type !== 'All') events = events.filter(e => e.type === type);
    return events.sort((a, b) => new Date(b.at) - new Date(a.at) || b.id.localeCompare(a.id));
  }

  static reassign(fromCandidateId, toCandidateId) {
    const events = this.getAll();
    let changed = 0;
    for (const e of events) {
      if (e.candidate_id === fromCandidateId) {
        e.candidate_id = toCandidateId;
        changed++;
      }
    }
    if (changed) writeCollection(COLLECTION, events);
    return changed;
  }
}

CandidateEvent.EVENT_TYPES = EVENT_TYPES;

module.exports = CandidateEvent;
