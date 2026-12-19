const express = require('express');
const router = express.Router();
const offerLetterController = require('../controllers/offerLetterController');

// Metrics & Eligible Offer-Stage Applications
router.get('/metrics', offerLetterController.getMetrics);
router.get('/eligible-applications', offerLetterController.getEligibleApplications);

// Candidate Secure Token Response Endpoints
router.get('/respond/:token/pdf', offerLetterController.downloadOfferPdfByToken);
router.get('/respond/:token', offerLetterController.getOfferByToken);
router.post('/respond/:token', offerLetterController.respondToOffer);

// Recruiter & HR Manager Offer Management
router.get('/', offerLetterController.getOffers);
router.post('/', offerLetterController.draftOffer);
router.get('/:id/pdf', offerLetterController.downloadOfferPdf);
router.patch('/:id/review', offerLetterController.reviewOffer);
router.get('/:id', offerLetterController.getOfferById);

module.exports = router;
