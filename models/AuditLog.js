const { readCollection, writeCollection } = require('../config/database');

const VALID_ACTIONS = [
  'STAGE_CHANGE',
  'HIRING_DECISION',
  'IDENTITY_REVEAL',
  'BLIND_MODE_TOGGLE',
  'OFFER_APPROVAL',
  'ROLE_CHANGE'
];

class AuditLog {
  static getAll() {
    return readCollection('audit_logs');
  }

  static findById(id) {
    return this.getAll().find(log => log.id === id) || null;
  }

  static _generateNextId(logs) {
    let maxNum = 1000;
    for (const l of logs) {
      const match = /^AUD-(\d+)$/i.exec(l.id || '');
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
    return `AUD-${maxNum + 1}`;
  }

  // Append-only audit log entry creator (tamper-resistant: no edit or delete methods)
  static record(data) {
    const logs = this.getAll();
    const action = (data.action || '').trim().toUpperCase();
    if (!VALID_ACTIONS.includes(action)) {
      throw new Error(`Invalid audit action "${data.action}". Must be one of: ${VALID_ACTIONS.join(', ')}`);
    }

    const entry = {
      id: this._generateNextId(logs),
      action,
      user: (data.user || 'System').trim(),
      user_id: data.user_id || null,
      role: (data.role || 'Admin').trim(),
      timestamp: data.timestamp || new Date().toISOString(),
      target: (data.target || '').trim(),
      old_value: data.old_value !== undefined && data.old_value !== null ? String(data.old_value) : '—',
      new_value: data.new_value !== undefined && data.new_value !== null ? String(data.new_value) : '—',
      details: data.details ? String(data.details).trim() : ''
    };

    logs.push(entry);
    writeCollection('audit_logs', logs);
    return entry;
  }

  static findWithFilters({ action, role, date_from, date_to, keyword, search } = {}) {
    let results = [...this.getAll()];

    // Action filter
    if (action && action !== 'All') {
      results = results.filter(l => (l.action || '').toLowerCase() === action.toLowerCase());
    }

    // Role filter
    if (role && role !== 'All') {
      results = results.filter(l => (l.role || '').toLowerCase() === role.toLowerCase());
    }

    // Date range start (inclusive)
    if (date_from && date_from.trim() !== '') {
      const fromStr = date_from.includes('T') ? date_from : `${date_from}T00:00:00.000Z`;
      const fromTime = new Date(fromStr).getTime();
      if (!Number.isNaN(fromTime)) {
        results = results.filter(l => new Date(l.timestamp).getTime() >= fromTime);
      }
    }

    // Date range end (inclusive)
    if (date_to && date_to.trim() !== '') {
      const toStr = date_to.includes('T') ? date_to : `${date_to}T23:59:59.999Z`;
      const toTime = new Date(toStr).getTime();
      if (!Number.isNaN(toTime)) {
        results = results.filter(l => new Date(l.timestamp).getTime() <= toTime);
      }
    }

    // Keyword search across all key fields
    const query = (keyword !== undefined ? keyword : search) || '';
    if (query.trim() !== '') {
      const q = query.trim().toLowerCase();
      results = results.filter(l => {
        return (
          (l.id && l.id.toLowerCase().includes(q)) ||
          (l.user && l.user.toLowerCase().includes(q)) ||
          (l.role && l.role.toLowerCase().includes(q)) ||
          (l.action && l.action.toLowerCase().includes(q)) ||
          (l.target && l.target.toLowerCase().includes(q)) ||
          (l.old_value && l.old_value.toLowerCase().includes(q)) ||
          (l.new_value && l.new_value.toLowerCase().includes(q)) ||
          (l.details && l.details.toLowerCase().includes(q))
        );
      });
    }

    // Sort newest first
    results.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return results;
  }

  static getSummaryMetrics() {
    const logs = this.getAll();
    const byAction = {};
    for (const act of VALID_ACTIONS) {
      byAction[act] = 0;
    }

    const actors = new Set();
    for (const l of logs) {
      if (byAction[l.action] !== undefined) {
        byAction[l.action]++;
      }
      if (l.user) actors.add(l.user);
    }

    return {
      total: logs.length,
      stage_changes: byAction.STAGE_CHANGE,
      hiring_decisions: byAction.HIRING_DECISION,
      identity_reveals: byAction.IDENTITY_REVEAL,
      blind_mode_toggles: byAction.BLIND_MODE_TOGGLE,
      offer_approvals: byAction.OFFER_APPROVAL,
      role_changes: byAction.ROLE_CHANGE,
      unique_actors: actors.size
    };
  }

  static toCsv(logs) {
    const escapeCell = (val) => {
      const str = val === undefined || val === null ? '' : String(val);
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = ['ID', 'Timestamp', 'User', 'Role', 'Action', 'Target', 'Old Value', 'New Value', 'Details'];
    const lines = [headers.join(',')];

    for (const log of logs) {
      lines.push([
        escapeCell(log.id),
        escapeCell(log.timestamp),
        escapeCell(log.user),
        escapeCell(log.role),
        escapeCell(log.action),
        escapeCell(log.target),
        escapeCell(log.old_value),
        escapeCell(log.new_value),
        escapeCell(log.details)
      ].join(','));
    }

    return lines.join('\r\n');
  }
}

AuditLog.VALID_ACTIONS = VALID_ACTIONS;
module.exports = AuditLog;
