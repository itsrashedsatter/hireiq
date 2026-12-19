const express = require('express');
const router = express.Router();
const auditLogController = require('../controllers/auditLogController');

// Metrics & CSV Export
router.get('/metrics', auditLogController.getMetrics);
router.get('/export', auditLogController.exportAuditLogsCsv);

// System Users & Role Change Auditing
router.get('/users', auditLogController.getUsers);
router.patch('/users/:id/role', auditLogController.updateUserRole);

// Append-Only Audit Trail Entries (no PUT/DELETE to keep trail tamper-resistant)
router.get('/', auditLogController.getAuditLogs);
router.post('/', auditLogController.createAuditLog);
router.get('/:id', auditLogController.getAuditLogById);

module.exports = router;
