/**
 * F6: Candidate Ranking & Auto-Shortlisting — /api/rankings
 * Author: M M Tariqul Islam Siam (23101118)
 */
const express = require('express');
const controller = require('../controllers/rankingController');

const router = express.Router();

router.get('/jobs', controller.listJobs);
router.get('/:jobId', controller.rankJob);
router.get('/:jobId/rule', controller.getRule);
router.put('/:jobId/rule', controller.saveRule);
router.post('/:jobId/auto-shortlist', controller.autoShortlist);
router.post('/:jobId/bulk', controller.bulkAction);

module.exports = router;
