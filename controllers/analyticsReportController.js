const RecruitmentAnalytics = require('../models/RecruitmentAnalytics');

// GET /api/analytics/reports
exports.getReports = async (req, res) => {
  try {
    const { start_date, end_date, department } = req.query;
    const report = RecruitmentAnalytics.getReport({ start_date, end_date, department });
    return res.status(200).json({ success: true, data: report });
  } catch (error) {
    console.error('Error generating recruitment analytics:', error);
    return res.status(500).json({ success: false, message: 'Server error generating analytics report' });
  }
};

// GET /api/analytics/reports/export/csv
exports.exportReportsCsv = async (req, res) => {
  try {
    const { start_date, end_date, department } = req.query;
    const csv = RecruitmentAnalytics.exportCsv({ start_date, end_date, department });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="hireiq-recruitment-analytics.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    console.error('Error exporting recruitment analytics CSV:', error);
    return res.status(500).json({ success: false, message: 'Server error exporting analytics CSV' });
  }
};
