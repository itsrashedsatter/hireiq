/**
 * F16: Hiring Team Collaboration & Internal Notes
 * Model: Notification — tells a team member they were @mentioned or that
 * someone replied to their note.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const { readCollection, writeCollection } = require('../config/database');
const ids = require('../config/ids');

const COLLECTION = 'notifications';
const TYPES = ['mention', 'reply'];

class Notification {
  static getAll() {
    return readCollection(COLLECTION);
  }

  /** Ids only ever count up, so a deleted notification's id is never reused. */
  static nextId(list) {
    return ids.nextId('NTF', list);
  }

  /** Create one notification per recipient (skipping the actor themself). */
  static createMany(recipientIds, { type, note_id, candidate_id, actor, message }) {
    if (!TYPES.includes(type)) throw new Error(`Unknown notification type: ${type}`);
    const list = this.getAll();
    const timestamp = new Date().toISOString();
    const created = [];
    for (const userId of [...new Set(recipientIds)]) {
      if (!userId || (actor && userId === actor.id)) continue;
      const n = {
        id: this.nextId(list),
        user_id: userId,
        type,
        note_id,
        candidate_id,
        actor_id: actor ? actor.id : null,
        actor_name: actor ? actor.name : 'Someone',
        message,
        read: false,
        created_at: timestamp
      };
      list.push(n);
      created.push(n);
    }
    if (created.length) writeCollection(COLLECTION, list);
    return created;
  }

  static getForUser(userId, { unreadOnly = false, limit = 30 } = {}) {
    const all = this.getAll().filter(n => n.user_id === userId);
    const unread = all.filter(n => !n.read).length;
    const items = (unreadOnly ? all.filter(n => !n.read) : all)
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
      .slice(0, limit);
    return { items, unread };
  }

  /** Marks the given ids (or all, when ids is empty) as read for that user. */
  static markRead(userId, ids = []) {
    const list = this.getAll();
    let changed = 0;
    for (const n of list) {
      if (n.user_id !== userId || n.read) continue;
      if (ids.length && !ids.includes(n.id)) continue;
      n.read = true;
      changed++;
    }
    if (changed) writeCollection(COLLECTION, list);
    return changed;
  }

  static deleteForNotes(noteIds) {
    const list = this.getAll();
    const kept = list.filter(n => !noteIds.includes(n.note_id));
    if (kept.length !== list.length) writeCollection(COLLECTION, kept);
  }

  static reassignCandidate(fromId, toId) {
    const list = this.getAll();
    let changed = false;
    for (const n of list) {
      if (n.candidate_id === fromId) {
        n.candidate_id = toId;
        changed = true;
      }
    }
    if (changed) writeCollection(COLLECTION, list);
  }
}

Notification.TYPES = TYPES;

module.exports = Notification;
