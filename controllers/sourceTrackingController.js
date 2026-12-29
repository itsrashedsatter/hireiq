const SourceCost = require('../models/SourceCost');

// GET /api/source-roi
exports.getSourceReport = async (req, res) => {
  try {
    const { start_date, end_date, department } = req.query;
    const report = SourceCost.getSourceReport({ start_date, end_date, department });
    return res.status(200).json({ success: true, data: report });
  } catch (error) {
    console.error('Error generating source effectiveness report:', error);
    return res.status(500).json({ success: false, message: 'Server error generating source report' });
  }
};

// GET /api/source-roi/costs
exports.getCosts = async (req, res) => {
  try {
    const costs = SourceCost.getAll();
    return res.status(200).json({ success: true, count: costs.length, data: costs });
  } catch (error) {
    console.error('Error fetching source costs:', error);
    return res.status(500).json({ success: false, message: 'Server error fetching source costs' });
  }
};

// POST /api/source-roi/costs
exports.createCost = async (req, res) => {
  try {
    const { job_posting_id, source, amount, spend_date, notes } = req.body;
    if (!source || String(source).trim() === '') {
      return res.status(400).json({ success: false, message: 'Source channel name is required' });
    }
    const parsedAmount = Number(amount);
    if (amount === undefined || amount === null || amount === '' || !Number.isFinite(parsedAmount) || parsedAmount < 0) {
      return res.status(400).json({ success: false, message: 'Valid non-negative spend amount is required' });
    }

    const created = SourceCost.create({ job_posting_id, source, amount: parsedAmount, spend_date, notes });
    return res.status(201).json({
      success: true,
      message: `Recorded $${created.amount} spend for ${created.source} (${created.id})`,
      data: created
    });
  } catch (error) {
    console.error('Error creating source cost:', error);
    return res.status(500).json({ success: false, message: 'Server error creating source cost' });
  }
};

// PUT /api/source-roi/costs/:id
exports.updateCost = async (req, res) => {
  try {
    const updated = SourceCost.update(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Spend entry not found' });
    }
    return res.status(200).json({
      success: true,
      message: `Updated spend entry ${updated.id}`,
      data: updated
    });
  } catch (error) {
    console.error('Error updating source cost:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// DELETE /api/source-roi/costs/:id
exports.deleteCost = async (req, res) => {
  try {
    const deleted = SourceCost.delete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Spend entry not found' });
    }
    return res.status(200).json({
      success: true,
      message: `Deleted spend entry ${req.params.id}`
    });
  } catch (error) {
    console.error('Error deleting source cost:', error);
    return res.status(500).json({ success: false, message: 'Server error deleting spend entry' });
  }
};

// GET /api/source-roi/export/csv
exports.exportSourceCsv = async (req, res) => {
  try {
    const { start_date, end_date, department } = req.query;
    const csv = SourceCost.exportCsv({ start_date, end_date, department });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="hireiq-source-roi-report.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    console.error('Error exporting source ROI CSV:', error);
    return res.status(500).json({ success: false, message: 'Server error exporting CSV' });
  }
};
