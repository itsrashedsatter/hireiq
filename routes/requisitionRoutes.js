const express = require('express');
const router = express.Router();
const requisitionController = require('../controllers/requisitionController');

// Metrics & Approved lookup
router.get('/metrics', requisitionController.getMetrics);
router.get('/approved', requisitionController.getApprovedRequisitions);

// CRUD & Approval Workflow
router.get('/', requisitionController.getRequisitions);
router.post('/', requisitionController.createRequisition);
router.get('/:id', requisitionController.getRequisitionById);
router.put('/:id', requisitionController.updateRequisition);
router.patch('/:id/review', requisitionController.reviewRequisition);
router.delete('/:id', requisitionController.deleteRequisition);

module.exports = router;
