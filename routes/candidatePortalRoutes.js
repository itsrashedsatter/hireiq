const express = require('express');
const router = express.Router();
const candidatePortalController = require('../controllers/candidatePortalController');

// Portal Metrics
router.get('/metrics', candidatePortalController.getPortalMetrics);

// Browse & Filter Open Jobs
router.get('/jobs', candidatePortalController.getOpenJobs);
router.get('/jobs/:id', candidatePortalController.getOpenJobById);

// Submit Application & Track Real-Time Status
router.post('/applications', candidatePortalController.submitApplication);
router.get('/applications/track', candidatePortalController.trackApplications);
router.get('/applications/:id', candidatePortalController.getApplicationStatusById);

module.exports = router;
