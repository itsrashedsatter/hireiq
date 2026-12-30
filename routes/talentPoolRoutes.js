/**
 * F15: Talent Pool & Past-Candidate Re-Matching — /api/talent-pool
 * Author: M M Tariqul Islam Siam (23101118)
 */
const express = require('express');
const controller = require('../controllers/talentPoolController');

const router = express.Router();

router.get('/', controller.list);
router.post('/', controller.add);
router.post('/sync', controller.sync);
router.get('/opportunities', controller.opportunities);
router.post('/match/:jobId', controller.rematch);
router.post('/match/:jobId/invite', controller.invite);
router.post('/match/:jobId/dismiss', controller.dismiss);
router.post('/:id/remove', controller.remove);

module.exports = router;
