const express = require('express');
const router = express.Router();
const analyticsReportController = require('../controllers/analyticsReportController');

router.get('/reports', analyticsReportController.getReports);
router.get('/reports/export/csv', analyticsReportController.exportReportsCsv);

module.exports = router;
