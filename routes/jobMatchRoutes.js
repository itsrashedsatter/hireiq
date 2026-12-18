const express = require('express');
const router = express.Router();
const jobMatchController = require('../controllers/jobMatchController');

router.get('/metrics', jobMatchController.getMetrics);
router.get('/candidates', jobMatchController.getCandidateResumes);
router.post('/evaluate', jobMatchController.evaluateMatch);
router.post('/evaluate-job/:jobId', jobMatchController.evaluateAllForJob);

router.get('/', jobMatchController.getMatches);
router.get('/:id', jobMatchController.getMatchById);
router.delete('/:id', jobMatchController.deleteMatch);

module.exports = router;
