/**
 * F14: Candidate Profile, Search & History
 * Routes: /api/candidates and /api/applications
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const express = require('express');
const candidateController = require('../controllers/candidateController');

const candidates = express.Router();
candidates.get('/metrics', candidateController.getMetrics);
candidates.get('/', candidateController.searchCandidates);
candidates.get('/:id', candidateController.getProfile);
candidates.put('/:id', candidateController.updateProfile);
candidates.post('/:id/unlock', candidateController.unlockFields);
candidates.get('/:id/timeline', candidateController.getTimeline);
candidates.get('/:id/duplicates', candidateController.getDuplicates);
candidates.post('/:id/merge', candidateController.mergeProfiles);
candidates.post('/:id/applications', candidateController.addApplication);

// Minimal application endpoints; F3 and F8 will extend these.
const applications = express.Router();
applications.get('/:id', candidateController.getApplication);
applications.patch('/:id/stage', candidateController.updateApplicationStage);

module.exports = { candidates, applications };
