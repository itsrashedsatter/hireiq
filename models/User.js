/**
 * F16: Hiring Team Collaboration & Internal Notes
 * Model: User — the hiring team members (demo users, no passwords).
 *
 * HireIQ has no login yet. The UI lets you pick who you are, and every
 * request carries that choice in the X-User-Id header. A real sign-in can
 * later replace the header without changing this model's callers.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const { readCollection } = require('../config/database');

const COLLECTION = 'users';

class User {
  static getAll() {
    return readCollection(COLLECTION);
  }

  static findById(id) {
    return this.getAll().find(u => u.id === id) || null;
  }

  static findByUsername(username) {
    const u = String(username || '').toLowerCase();
    return this.getAll().find(x => x.username.toLowerCase() === u) || null;
  }

  /** Public view (safe to send to any team member). */
  static toPublic(user) {
    if (!user) return null;
    const { id, name, username, role, initials } = user;
    return { id, name, username, role, initials };
  }
}

module.exports = User;
