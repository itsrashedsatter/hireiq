const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');

// GET /api/dashboard/summary (supports optional ?department=...&alert_type=...)
router.get('/summary', dashboardController.getSummary);

// Friendly alias for root dashboard API
router.get('/', dashboardController.getSummary);

module.exports = router;
