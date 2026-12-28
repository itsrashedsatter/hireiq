const express = require('express');
const cors = require('cors');
const path = require('path');
const jobPostingRoutes = require('./routes/jobPostingRoutes');
const requisitionRoutes = require('./routes/requisitionRoutes');
const jobMatchRoutes = require('./routes/jobMatchRoutes');
const emailRoutes = require('./routes/emailRoutes');
const candidatePortalRoutes = require('./routes/candidatePortalRoutes');
const auditLogRoutes = require('./routes/auditLogRoutes');
const blindScreeningRoutes = require('./routes/blindScreeningRoutes');
const offerLetterRoutes = require('./routes/offerLetterRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const JobPosting = require('./models/JobPosting');
const OfferLetter = require('./models/OfferLetter');

const app = express();
const PORT = process.env.PORT || 8000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static frontend views
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/job-postings', jobPostingRoutes);
app.use('/api/requisitions', requisitionRoutes);
app.use('/api/job-matches', jobMatchRoutes);
app.use('/api/email', emailRoutes);
app.use('/api/portal', candidatePortalRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use('/api/blind-screening', blindScreeningRoutes);
app.use('/api/offers', offerLetterRoutes);
app.use('/api/dashboard', dashboardRoutes);

// System Health & Info
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    project: 'HireIQ - AI-Powered Recruitment & ATS',
    sprint: 'Sprint 1, Sprint 2, Sprint 3 & Sprint 4',
    features: [
      { id: 'F1', name: 'Job Requisition & Approval Workflow', author: 'Rashed Satter (24241101)' },
      { id: 'F2', name: 'Job Posting Management', author: 'Rashed Satter (24241101)' },
      { id: 'F3', name: 'Candidate Application Portal', author: 'Saad Bin Shadi Srabon (24301191)' },
      { id: 'F5', name: 'AI Job-Match Scoring & Skill Gap Analysis', author: 'Rashed Satter (24241101)' },
      { id: 'F7', name: 'Blind Screening Mode', author: 'Saad Bin Shadi Srabon (24301191)' },
      { id: 'F12', name: 'Offer Letter Generation & Offer Response Tracking', author: 'Saad Bin Shadi Srabon (24301191)' },
      { id: 'F13', name: 'Automated Email Notification Engine', author: 'Mehrab Arefin (22301510)' },
      { id: 'F17', name: 'Recruiter Dashboard & Pending-Action Alerts', author: 'Saad Bin Shadi Srabon (24301191)' },
      { id: 'F20', name: 'Hiring Audit Trail & Activity Log', author: 'Saad Bin Shadi Srabon (24301191)' }
    ]
  });
});

// Periodic background check to auto-close expired postings and mark expired offers (every 60s)
setInterval(() => {
  try {
    JobPosting.checkAndCloseExpired();
    OfferLetter.checkAndMarkExpired();
  } catch (err) {
    console.error('Error during automatic deadline check:', err);
  }
}, 60 * 1000);

// Initial check on startup
JobPosting.checkAndCloseExpired();
OfferLetter.checkAndMarkExpired();

// Serve Job Requisitions & Approval Workflow UI explicitly (F1)
app.get('/requisitions', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'requisitions.html'));
});

// Serve Candidate Application Portal UI explicitly (F3)
app.get('/portal', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'portal.html'));
});

// Serve AI Job-Match Scoring & Skill Gap Analysis UI explicitly (F5)
app.get('/match-analysis', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'match-analysis.html'));
});

// Serve Blind Screening Mode UI explicitly (F7)
app.get('/blind-screening', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'blind-screening.html'));
});

// Serve Offer Letter Management UI explicitly (F12)
app.get('/offers', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'offers.html'));
});

// Serve Candidate Offer Response Page explicitly (F12)
app.get('/offer-response', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'offer-response.html'));
});

// Serve Email Management UI explicitly (F13)
app.get('/email-manager', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'email-manager.html'));
});

// Serve Hiring Audit Trail & Activity Log UI explicitly (F20)
app.get('/audit-logs', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'audit-logs.html'));
});

// Serve Recruiter Dashboard & Pending-Action Alerts UI explicitly (F17)
app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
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
    console.log(`  - F1:  Job Requisition Workflow (Rashed Satter)   `);
    console.log(`  - F2:  Job Posting Management (Rashed Satter)     `);
    console.log(`  - F3:  Candidate Application Portal (Saad Srabon) `);
    console.log(`  - F5:  AI Job-Match Scoring (Rashed Satter)       `);
    console.log(`  - F7:  Blind Screening Mode (Saad Srabon)         `);
    console.log(`  - F12: Offer Letter & Response (Saad Srabon)      `);
    console.log(`  - F13: Automated Email Engine (Mehrab Arefin)     `);
    console.log(`  - F17: Recruiter Dashboard & Alerts (Saad Srabon) `);
    console.log(`  - F20: Hiring Audit Trail & Log (Saad Srabon)     `);
    console.log(` Local URL: http://localhost:${PORT}                 `);
    console.log(` Recruiter Dashboard: http://localhost:${PORT}/dashboard`);
    console.log(` Candidate Portal UI: http://localhost:${PORT}/portal.html`);
    console.log(` Blind Screening UI:  http://localhost:${PORT}/blind-screening.html`);
    console.log(` Offer Letters UI:    http://localhost:${PORT}/offers.html`);
    console.log(` Audit Trail UI:      http://localhost:${PORT}/audit-logs.html`);
    console.log(` Requisitions UI:     http://localhost:${PORT}/requisitions.html`);
    console.log(` Match Analysis UI:   http://localhost:${PORT}/match-analysis.html`);
    console.log(` Email Engine UI:     http://localhost:${PORT}/email-manager.html`);
    console.log(`====================================================`);
  });
}

module.exports = app;
