const express = require('express');
const router = express.Router();
const blindScreeningController = require('../controllers/blindScreeningController');

// Summary Metrics
router.get('/metrics', blindScreeningController.getMetrics);

// Per-Job Blind Screening Controls
router.get('/jobs', blindScreeningController.getJobsWithBlindStatus);
router.patch('/jobs/:jobId/toggle', blindScreeningController.toggleJobBlindScreening);

// Blind Screening Queue & Actions (Masked vs Revealed)
router.get('/applications', blindScreeningController.getScreeningApplications);
router.get('/applications/:applicationId', blindScreeningController.getScreeningApplicationById);
router.post('/applications/:applicationId/reveal', blindScreeningController.revealCandidateIdentity);
router.post('/applications/:applicationId/shortlist', blindScreeningController.shortlistApplication);
router.patch('/applications/:applicationId/status', blindScreeningController.updateScreeningStatus);

module.exports = router;
