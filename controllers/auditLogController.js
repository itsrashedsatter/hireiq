const AuditLog = require('../models/AuditLog');
const User = require('../models/User');

// GET /api/audit-logs/metrics
exports.getMetrics = async (req, res) => {
  try {
    const metrics = AuditLog.getSummaryMetrics();
    return res.status(200).json({
      success: true,
      data: {
        ...metrics,
        valid_actions: AuditLog.VALID_ACTIONS,
        valid_roles: User.VALID_ROLES
      }
    });
  } catch (error) {
    console.error('Error fetching audit metrics:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving audit metrics' });
  }
};

// GET /api/audit-logs
exports.getAuditLogs = async (req, res) => {
  try {
    const { action, role, date_from, date_to, keyword, search } = req.query;
    const logs = AuditLog.findWithFilters({
      action,
      role,
      date_from,
      date_to,
      keyword,
      search
    });

    return res.status(200).json({
      success: true,
      count: logs.length,
      data: logs
    });
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving audit logs' });
  }
};

// GET /api/audit-logs/export
exports.exportAuditLogsCsv = async (req, res) => {
  try {
    const { action, role, date_from, date_to, keyword, search } = req.query;
    const logs = AuditLog.findWithFilters({
      action,
      role,
      date_from,
      date_to,
      keyword,
      search
    });

    const csv = AuditLog.toCsv(logs);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="hireiq_audit_logs.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    console.error('Error exporting audit logs CSV:', error);
    return res.status(500).json({ success: false, message: 'Server error exporting audit logs' });
  }
};

// GET /api/audit-logs/users
exports.getUsers = async (req, res) => {
  try {
    const users = User.getAll();
    return res.status(200).json({
      success: true,
      count: users.length,
      valid_roles: User.VALID_ROLES,
      data: users
    });
  } catch (error) {
    console.error('Error fetching users:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving users' });
  }
};

// PATCH /api/audit-logs/users/:id/role
exports.updateUserRole = async (req, res) => {
  try {
    const { new_role, actor_name, actor_role, actor_id, reason } = req.body;
    if (!new_role) {
      return res.status(400).json({ success: false, message: 'new_role is required' });
    }

    const result = User.updateRole(req.params.id, new_role);
    if (!result) {
      return res.status(404).json({ success: false, message: `User ${req.params.id} not found` });
    }

    const auditEntry = AuditLog.record({
      action: 'ROLE_CHANGE',
      user: actor_name || 'Saad Bin Shadi Srabon',
      user_id: actor_id || 'USR-101',
      role: actor_role || 'Admin',
      target: `User ${result.user.id} (${result.user.name})`,
      old_value: result.oldRole,
      new_value: result.newRole,
      details: reason || `Changed user role from ${result.oldRole} to ${result.newRole}.`
    });

    return res.status(200).json({
      success: true,
      message: `Updated ${result.user.name}'s role from ${result.oldRole} to ${result.newRole}`,
      data: result.user,
      audit_log: auditEntry
    });
  } catch (error) {
    console.error('Error updating user role:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// POST /api/audit-logs
exports.createAuditLog = async (req, res) => {
  try {
    const { action, user, user_id, role, target, old_value, new_value, details, timestamp } = req.body;

    if (!action || !String(action).trim()) {
      return res.status(400).json({ success: false, message: 'Audit action is required' });
    }
    if (!user || !String(user).trim()) {
      return res.status(400).json({ success: false, message: 'Actor user name is required' });
    }
    if (!role || !String(role).trim()) {
      return res.status(400).json({ success: false, message: 'Actor role is required' });
    }
    if (!target || !String(target).trim()) {
      return res.status(400).json({ success: false, message: 'Audit target is required' });
    }
    if (new_value === undefined || new_value === null || String(new_value).trim() === '') {
      return res.status(400).json({ success: false, message: 'new_value is required' });
    }

    const normalizedAction = String(action).trim().toUpperCase();
    if (!AuditLog.VALID_ACTIONS.includes(normalizedAction)) {
      return res.status(400).json({
        success: false,
        message: `Invalid audit action "${action}". Must be one of: ${AuditLog.VALID_ACTIONS.join(', ')}`
      });
    }

    const entry = AuditLog.record({
      action: normalizedAction,
      user,
      user_id,
      role,
      target,
      old_value,
      new_value,
      details,
      timestamp
    });

    return res.status(201).json({
      success: true,
      message: 'Audit trail entry recorded successfully',
      data: entry
    });
  } catch (error) {
    console.error('Error creating audit log:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// GET /api/audit-logs/:id
exports.getAuditLogById = async (req, res) => {
  try {
    const entry = AuditLog.findById(req.params.id);
    if (!entry) {
      return res.status(404).json({ success: false, message: `Audit log ${req.params.id} not found` });
    }
    return res.status(200).json({ success: true, data: entry });
  } catch (error) {
    console.error('Error fetching audit log:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving audit log' });
  }
};
