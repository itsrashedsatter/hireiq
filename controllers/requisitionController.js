const Requisition = require('../models/Requisition');

// GET /api/requisitions
exports.getRequisitions = async (req, res) => {
  try {
    const { search, status, department, priority } = req.query;
    const requisitions = Requisition.findWithFilters({ search, status, department, priority });
    return res.status(200).json({
      success: true,
      count: requisitions.length,
      data: requisitions
    });
  } catch (error) {
    console.error('Error fetching requisitions:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving requisitions' });
  }
};

// GET /api/requisitions/metrics
exports.getMetrics = async (req, res) => {
  try {
    const metrics = Requisition.getSummaryMetrics();
    return res.status(200).json({
      success: true,
      data: metrics
    });
  } catch (error) {
    console.error('Error fetching requisition metrics:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving requisition metrics' });
  }
};

// GET /api/requisitions/approved
exports.getApprovedRequisitions = async (req, res) => {
  try {
    const requisitions = Requisition.getApproved();
    return res.status(200).json({
      success: true,
      count: requisitions.length,
      data: requisitions
    });
  } catch (error) {
    console.error('Error fetching approved requisitions:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving requisitions' });
  }
};

// GET /api/requisitions/:id
exports.getRequisitionById = async (req, res) => {
  try {
    const requisition = Requisition.getById(req.params.id);
    if (!requisition) {
      return res.status(404).json({ success: false, message: 'Requisition not found' });
    }
    return res.status(200).json({ success: true, data: requisition });
  } catch (error) {
    console.error('Error fetching requisition:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving requisition' });
  }
};

// POST /api/requisitions
exports.createRequisition = async (req, res) => {
  try {
    const { title, department, headcount, justification, budget_range, priority, requested_by } = req.body;

    if (!title || title.trim() === '') {
      return res.status(400).json({ success: false, message: 'Role title is required' });
    }
    if (!department || department.trim() === '') {
      return res.status(400).json({ success: false, message: 'Department is required' });
    }
    const parsedHeadcount = parseInt(headcount, 10);
    if (!parsedHeadcount || parsedHeadcount < 1) {
      return res.status(400).json({ success: false, message: 'Headcount must be at least 1' });
    }
    if (!budget_range || budget_range.trim() === '') {
      return res.status(400).json({ success: false, message: 'Budget range is required' });
    }
    if (!justification || justification.trim() === '') {
      return res.status(400).json({ success: false, message: 'Business justification is required' });
    }

    const created = Requisition.create({
      title,
      department,
      headcount: parsedHeadcount,
      justification,
      budget_range,
      priority,
      requested_by
    });

    return res.status(201).json({
      success: true,
      message: `Vacancy requisition ${created.id} submitted for HR approval`,
      data: created
    });
  } catch (error) {
    console.error('Error creating requisition:', error);
    return res.status(500).json({ success: false, message: 'Server error creating requisition' });
  }
};

// PUT /api/requisitions/:id
exports.updateRequisition = async (req, res) => {
  try {
    const { title, department, headcount, justification, budget_range } = req.body;
    if (title !== undefined && title.trim() === '') {
      return res.status(400).json({ success: false, message: 'Role title cannot be empty' });
    }
    if (department !== undefined && department.trim() === '') {
      return res.status(400).json({ success: false, message: 'Department cannot be empty' });
    }
    if (headcount !== undefined && (!parseInt(headcount, 10) || parseInt(headcount, 10) < 1)) {
      return res.status(400).json({ success: false, message: 'Headcount must be at least 1' });
    }
    if (budget_range !== undefined && budget_range.trim() === '') {
      return res.status(400).json({ success: false, message: 'Budget range cannot be empty' });
    }
    if (justification !== undefined && justification.trim() === '') {
      return res.status(400).json({ success: false, message: 'Justification cannot be empty' });
    }

    const updated = Requisition.updateAndResubmit(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Requisition not found' });
    }

    return res.status(200).json({
      success: true,
      message: `Requisition ${updated.id} updated and submitted for HR review`,
      data: updated
    });
  } catch (error) {
    console.error('Error updating requisition:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// PATCH /api/requisitions/:id/review
exports.reviewRequisition = async (req, res) => {
  try {
    const { action, reviewed_by, reason, notes } = req.body;
    if (!action) {
      return res.status(400).json({ success: false, message: 'Review action is required (approve, reject, or request_changes)' });
    }

    const updated = Requisition.review(req.params.id, { action, reviewed_by, reason, notes });
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Requisition not found' });
    }

    const labels = {
      approve: 'approved',
      reject: 'rejected',
      request_changes: 'marked as Changes Requested'
    };

    return res.status(200).json({
      success: true,
      message: `Requisition ${updated.id} ${labels[action] || 'reviewed'}`,
      data: updated
    });
  } catch (error) {
    console.error('Error reviewing requisition:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// DELETE /api/requisitions/:id
exports.deleteRequisition = async (req, res) => {
  try {
    const result = Requisition.delete(req.params.id);
    if (!result.deleted) {
      return res.status(404).json({ success: false, message: 'Requisition not found' });
    }
    return res.status(200).json({
      success: true,
      message: `Requisition ${req.params.id} deleted successfully`
    });
  } catch (error) {
    console.error('Error deleting requisition:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};
