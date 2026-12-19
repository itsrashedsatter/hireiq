const { readCollection, writeCollection } = require('../config/database');

const VALID_ROLES = ['Admin', 'HR Manager', 'Recruiter', 'Hiring Manager', 'Interviewer'];

class User {
  static getAll() {
    return readCollection('users');
  }

  static findById(id) {
    return this.getAll().find(u => u.id === id) || null;
  }

  static findByEmail(email) {
    if (!email) return null;
    const normalized = email.trim().toLowerCase();
    return this.getAll().find(u => (u.email || '').toLowerCase() === normalized) || null;
  }

  static _generateNextId(users) {
    let maxNum = 100;
    for (const u of users) {
      const match = /^USR-(\d+)$/i.exec(u.id || '');
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
    return `USR-${maxNum + 1}`;
  }

  static create(data) {
    const users = this.getAll();
    const role = data.role || 'Recruiter';
    if (!VALID_ROLES.includes(role)) {
      throw new Error(`Invalid role. Must be one of: ${VALID_ROLES.join(', ')}`);
    }

    const timestamp = new Date().toISOString();
    const newUser = {
      id: this._generateNextId(users),
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      role,
      department: (data.department || 'Human Resources').trim(),
      created_at: timestamp,
      updated_at: timestamp
    };

    users.push(newUser);
    writeCollection('users', users);
    return newUser;
  }

  static updateRole(id, newRole) {
    if (!VALID_ROLES.includes(newRole)) {
      throw new Error(`Invalid role. Must be one of: ${VALID_ROLES.join(', ')}`);
    }

    const users = this.getAll();
    const index = users.findIndex(u => u.id === id);
    if (index === -1) return null;

    const oldRole = users[index].role;
    users[index].role = newRole;
    users[index].updated_at = new Date().toISOString();
    writeCollection('users', users);

    return {
      oldRole,
      newRole,
      user: users[index]
    };
  }
}

User.VALID_ROLES = VALID_ROLES;
module.exports = User;
