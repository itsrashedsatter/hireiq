const express = require('express');
const router = express.Router();
const sourceTrackingController = require('../controllers/sourceTrackingController');

router.get('/', sourceTrackingController.getSourceReport);
router.get('/export/csv', sourceTrackingController.exportSourceCsv);

router.get('/costs', sourceTrackingController.getCosts);
router.post('/costs', sourceTrackingController.createCost);
router.put('/costs/:id', sourceTrackingController.updateCost);
router.delete('/costs/:id', sourceTrackingController.deleteCost);

module.exports = router;
