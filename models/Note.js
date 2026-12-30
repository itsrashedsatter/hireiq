/**
 * F16: Hiring Team Collaboration & Internal Notes
 * Model: Note — internal comments about a candidate, written by the hiring
 * team and never shown to candidates.
 *
 * Rules
 *  - visibility "team": every team member can read it.
 *    visibility "private": only the author can read it (a personal note).
 *  - Replies form one level of threading under a team note.
 *  - @username mentions notify that person (team notes only).
 *  - Only the author can edit or delete a note. Any team member can pin a
 *    team note; a private note can be pinned by its author.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const { readCollection, writeCollection } = require('../config/database');
const ids = require('../config/ids');
const User = require('./User');
const Notification = require('./Notification');
const CandidateEvent = require('./CandidateEvent');

const COLLECTION = 'notes';
const VISIBILITIES = ['team', 'private'];
const MAX_LENGTH = 2000;
const MENTION_RE = /(^|[^A-Za-z0-9_.@])@([A-Za-z0-9_.-]{2,30})/g;

class NoteError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Finds @usernames in text. Returns known user ids and unknown names. */
function parseMentions(body) {
  const ids = [];
  const unknown = [];
  let m;
  MENTION_RE.lastIndex = 0;
  while ((m = MENTION_RE.exec(body)) !== null) {
    const name = m[2].replace(/[.-]+$/, '');
    const user = User.findByUsername(name);
    if (user) {
      if (!ids.includes(user.id)) ids.push(user.id);
    } else if (!unknown.includes(name)) {
      unknown.push(name);
    }
  }
  return { ids, unknown };
}

function excerpt(text, n = 120) {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

function canSee(note, userId) {
  return note.visibility === 'team' || note.author_id === userId;
}

class Note {
  static getAll() {
    return readCollection(COLLECTION);
  }

  /** Ids only ever count up, so a deleted note's id is never reused. */
  static nextId(notes) {
    return ids.nextId('NOTE', notes);
  }

  /** Adds author and mentioned users' public details for display. */
  static present(note, viewerId) {
    const author = User.toPublic(User.findById(note.author_id));
    return {
      ...note,
      author,
      mentioned_users: note.mentions.map(id => User.toPublic(User.findById(id))).filter(Boolean),
      can_edit: note.author_id === viewerId && !note.deleted,
      can_pin: !note.parent_id && !note.deleted && (note.visibility === 'team' || note.author_id === viewerId)
    };
  }

  static findVisible(id, viewerId) {
    const note = this.getAll().find(n => n.id === id);
    if (!note || !canSee(note, viewerId)) return null;
    return note;
  }

  /**
   * Threads for one candidate as seen by `viewerId`: pinned first, then
   * newest; replies oldest first under their parent.
   */
  static getThreads(candidateId, viewerId, { application_id } = {}) {
    const visible = this.getAll().filter(n => n.candidate_id === candidateId && canSee(n, viewerId));
    let roots = visible.filter(n => !n.parent_id);
    if (application_id) {
      roots = application_id === 'general'
        ? roots.filter(n => !n.application_id)
        : roots.filter(n => n.application_id === application_id);
    }
    roots.sort((a, b) => (b.pinned - a.pinned) || b.created_at.localeCompare(a.created_at));
    const threads = roots
      .filter(root => !root.deleted || visible.some(r => r.parent_id === root.id && !r.deleted))
      .map(root => ({
        ...this.present(root, viewerId),
        replies: visible
          .filter(r => r.parent_id === root.id && !r.deleted)
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map(r => this.present(r, viewerId))
      }));
    return {
      threads,
      counts: {
        total: visible.filter(n => !n.deleted).length,
        team: visible.filter(n => !n.deleted && n.visibility === 'team').length,
        private: visible.filter(n => !n.deleted && n.visibility === 'private').length,
        pinned: roots.filter(n => n.pinned && !n.deleted).length
      }
    };
  }

  static create({ candidate_id, author, body, visibility = 'team', application_id = null, parent_id = null }) {
    const text = String(body || '').trim();
    if (!text) throw new NoteError('Write something before posting');
    if (text.length > MAX_LENGTH) throw new NoteError(`Notes can be at most ${MAX_LENGTH} characters`);
    if (!VISIBILITIES.includes(visibility)) throw new NoteError('visibility must be "team" or "private"');

    const notes = this.getAll();
    let parent = null;
    if (parent_id) {
      parent = notes.find(n => n.id === parent_id);
      if (!parent || !canSee(parent, author.id) || parent.candidate_id !== candidate_id) throw new NoteError('The note you are replying to was not found', 404);
      if (parent.parent_id) throw new NoteError('Replies can only be added to a top-level note');
      if (parent.deleted) throw new NoteError('You cannot reply to a deleted note');
      if (parent.visibility === 'private') throw new NoteError('Private notes cannot have replies');
      visibility = 'team';
      application_id = parent.application_id;
    }

    const mentions = parseMentions(text);
    if (visibility === 'private' && mentions.ids.length) {
      throw new NoteError('Mentions only work in team notes. Make the note visible to the team or remove the @mention.');
    }

    const timestamp = new Date().toISOString();
    const note = {
      id: this.nextId(notes),
      candidate_id,
      application_id: application_id || null,
      parent_id: parent ? parent.id : null,
      author_id: author.id,
      body: text,
      visibility,
      mentions: mentions.ids,
      pinned: false,
      edited: false,
      deleted: false,
      created_at: timestamp,
      updated_at: timestamp
    };
    notes.push(note);
    writeCollection(COLLECTION, notes);

    if (visibility === 'team') {
      const mentionedIds = mentions.ids;
      Notification.createMany(mentionedIds, {
        type: 'mention',
        note_id: note.id,
        candidate_id,
        actor: author,
        message: `${author.name} mentioned you: “${excerpt(text, 90)}”`
      });
      if (parent && !mentionedIds.includes(parent.author_id)) {
        Notification.createMany([parent.author_id], {
          type: 'reply',
          note_id: note.id,
          candidate_id,
          actor: author,
          message: `${author.name} replied to your note: “${excerpt(text, 90)}”`
        });
      }
      // Private notes stay out of the shared timeline.
      CandidateEvent.record({
        candidate_id,
        type: 'note_added',
        title: parent ? `${author.name} replied to a note` : `${author.name} added a note`,
        details: excerpt(text),
        actor: author,
        related: { note_id: note.id, application_id: note.application_id }
      });
    }

    return { note: this.present(note, author.id), unknown_mentions: mentions.unknown };
  }

  static update(id, user, { body }) {
    const notes = this.getAll();
    const note = notes.find(n => n.id === id);
    if (!note || !canSee(note, user.id) || note.deleted) throw new NoteError('Note not found', 404);
    if (note.author_id !== user.id) throw new NoteError('Only the author can edit this note', 403);
    const text = String(body || '').trim();
    if (!text) throw new NoteError('A note cannot be empty');
    if (text.length > MAX_LENGTH) throw new NoteError(`Notes can be at most ${MAX_LENGTH} characters`);

    const mentions = parseMentions(text);
    if (note.visibility === 'private' && mentions.ids.length) {
      throw new NoteError('Mentions only work in team notes.');
    }
    const newlyMentioned = mentions.ids.filter(m => !note.mentions.includes(m));
    note.body = text;
    note.mentions = mentions.ids;
    note.edited = true;
    note.updated_at = new Date().toISOString();
    writeCollection(COLLECTION, notes);

    if (note.visibility === 'team' && newlyMentioned.length) {
      Notification.createMany(newlyMentioned, {
        type: 'mention',
        note_id: note.id,
        candidate_id: note.candidate_id,
        actor: user,
        message: `${user.name} mentioned you: “${excerpt(text, 90)}”`
      });
    }
    return { note: this.present(note, user.id), unknown_mentions: mentions.unknown };
  }

  /**
   * Author-only. A note with replies keeps its place in the thread as
   * "deleted" so the replies still make sense; otherwise it is removed.
   */
  static remove(id, user) {
    const notes = this.getAll();
    const note = notes.find(n => n.id === id);
    if (!note || !canSee(note, user.id) || note.deleted) throw new NoteError('Note not found', 404);
    if (note.author_id !== user.id) throw new NoteError('Only the author can delete this note', 403);

    const hasReplies = notes.some(n => n.parent_id === note.id && !n.deleted);
    let remaining;
    if (hasReplies) {
      note.deleted = true;
      note.body = '';
      note.mentions = [];
      note.pinned = false;
      note.updated_at = new Date().toISOString();
      remaining = notes;
    } else {
      remaining = notes.filter(n => n.id !== note.id);
    }
    writeCollection(COLLECTION, remaining);
    Notification.deleteForNotes([note.id]);
    return { soft: hasReplies };
  }

  static setPinned(id, user, pinned) {
    const notes = this.getAll();
    const note = notes.find(n => n.id === id);
    if (!note || !canSee(note, user.id) || note.deleted) throw new NoteError('Note not found', 404);
    if (note.parent_id) throw new NoteError('Only top-level notes can be pinned');
    if (note.visibility === 'private' && note.author_id !== user.id) throw new NoteError('Only the author can pin a private note', 403);
    note.pinned = Boolean(pinned);
    note.pinned_by = note.pinned ? user.id : null;
    note.updated_at = new Date().toISOString();
    writeCollection(COLLECTION, notes);
    return this.present(note, user.id);
  }

  /** Visible note counts per candidate (for list badges). */
  static countsByCandidate(viewerId) {
    const counts = {};
    for (const n of this.getAll()) {
      if (n.deleted || !canSee(n, viewerId)) continue;
      counts[n.candidate_id] = (counts[n.candidate_id] || 0) + 1;
    }
    return counts;
  }

  static reassignCandidate(fromId, toId) {
    const notes = this.getAll();
    let changed = false;
    for (const n of notes) {
      if (n.candidate_id === fromId) {
        n.candidate_id = toId;
        changed = true;
      }
    }
    if (changed) writeCollection(COLLECTION, notes);
    Notification.reassignCandidate(fromId, toId);
  }
}

Note.NoteError = NoteError;
Note.VISIBILITIES = VISIBILITIES;
Note.MAX_LENGTH = MAX_LENGTH;
Note.parseMentions = parseMentions;

module.exports = Note;
