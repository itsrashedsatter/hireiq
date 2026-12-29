const express = require('express');
const cors = require('cors');
const path = require('path');
const jobPostingRoutes = require('./routes/jobPostingRoutes');
const requisitionRoutes = require('./routes/requisitionRoutes');
const jobMatchRoutes = require('./routes/jobMatchRoutes');
const sourceRoutes = require('./routes/sourceRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const emailRoutes = require('./routes/emailRoutes');
const JobPosting = require('./models/JobPosting');

const app = express();
const PORT = process.env.PORT || 8000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static frontend views
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/job-postings', jobPostingRoutes);
app.use('/api/requisitions', requisitionRoutes);
app.use('/api/job-matches', jobMatchRoutes);
app.use('/api/source-roi', sourceRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/email', emailRoutes);

// System Health & Info
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    project: 'HireIQ - AI-Powered Recruitment & ATS',
    sprint: 'Sprint 1, Sprint 2, Sprint 3 & Sprint 4',
    features: [
      { id: 'F1', name: 'Job Requisition & Approval Workflow', author: 'Rashed Satter (24241101)' },
      { id: 'F2', name: 'Job Posting Management', author: 'Rashed Satter (24241101)' },
      { id: 'F5', name: 'AI Job-Match Scoring & Skill Gap Analysis', author: 'Rashed Satter (24241101)' },
      { id: 'F18', name: 'Recruitment Analytics & Reports', author: 'Rashed Satter (24241101)' },
      { id: 'F19', name: 'Source Effectiveness & Cost-per-Hire Tracking', author: 'Rashed Satter (24241101)' },
      { id: 'F13', name: 'Automated Email Notification Engine', author: 'Mehrab Arefin (22301510)' }
    ]
  });
});

// Periodic background check to auto-close postings past their deadline (every 60s)
setInterval(() => {
  try {
    JobPosting.checkAndCloseExpired();
  } catch (err) {
    console.error('Error during automatic deadline check:', err);
  }
}, 60 * 1000);

// Initial check on startup
JobPosting.checkAndCloseExpired();

// Serve Job Requisitions & Approval Workflow UI explicitly (F1)
app.get('/requisitions', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'requisitions.html'));
});

// Serve AI Job-Match Scoring & Skill Gap Analysis UI explicitly (F5)
app.get('/match-analysis', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'match-analysis.html'));
});

// Serve Source Effectiveness & Cost-per-Hire UI explicitly (F19)
app.get('/source-roi', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'source-roi.html'));
});

// Serve Recruitment Analytics & Reports UI explicitly (F18)
app.get('/reports', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'reports.html'));
});

// Serve Email Management UI explicitly (F13)
app.get('/email-manager', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'email-manager.html'));
});

// Fallback to frontend index
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start Server
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(` HireIQ Recruitment Platform Server is running!    `);
    console.log(` Course: CSE470 Software Engineering (BRACU)        `);
    console.log(` Implemented Features:                              `);
    console.log(`  - F1: Job Requisition Workflow (Rashed Satter)    `);
    console.log(`  - F2: Job Posting Management (Rashed Satter)      `);
    console.log(`  - F5: AI Job-Match Scoring (Rashed Satter)        `);
    console.log(`  - F18: Recruitment Analytics (Rashed Satter)      `);
    console.log(`  - F19: Source ROI & Cost-per-Hire (Rashed Satter) `);
    console.log(`  - F13: Automated Email Engine (Mehrab Arefin)     `);
    console.log(` Local URL: http://localhost:${PORT}                 `);
    console.log(` Requisitions UI: http://localhost:${PORT}/requisitions.html`);
    console.log(` Match Analysis UI: http://localhost:${PORT}/match-analysis.html`);
    console.log(` Source ROI UI: http://localhost:${PORT}/source-roi.html`);
    console.log(` Analytics UI: http://localhost:${PORT}/reports.html`);
    console.log(` Email Engine UI: http://localhost:${PORT}/email-manager.html`);
    console.log(`====================================================`);
  });
}

module.exports = app;
