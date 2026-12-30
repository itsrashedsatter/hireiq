const express = require('express');
const cors = require('cors');
const path = require('path');
const jobPostingRoutes = require('./routes/jobPostingRoutes');
const requisitionRoutes = require('./routes/requisitionRoutes');
const emailRoutes = require('./routes/emailRoutes');
const resumeRoutes = require('./routes/resumeRoutes');
const candidateRoutes = require('./routes/candidateRoutes');
const currentUser = require('./middleware/currentUser');
const jobMatchRoutes = require('./routes/jobMatchRoutes');
const collaborationRoutes = require('./routes/collaborationRoutes');
const rankingRoutes = require('./routes/rankingRoutes');
const talentPoolRoutes = require('./routes/talentPoolRoutes');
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
app.use('/api/email', emailRoutes);
app.use('/api', currentUser); // who is acting: team member from X-User-Id (F16) or a generic recruiter
app.use('/api/resumes', resumeRoutes); // F4: Resume Parsing & Data Extraction
app.use('/api/candidates/:candidateId/notes', collaborationRoutes.candidateNotes); // F16: Internal notes
app.use('/api/candidates', candidateRoutes.candidates); // F14: Candidate Profile, Search & History
app.use('/api/applications', candidateRoutes.applications); // F14 (minimal; extended by F3/F8)
app.use('/api/job-matches', jobMatchRoutes); // F5: AI Job-Match Scoring
app.use('/api/users', collaborationRoutes.users); // F16: Hiring team members (demo users)
app.use('/api/notes', collaborationRoutes.notes); // F16: Edit, delete, pin notes
app.use('/api/notifications', collaborationRoutes.notifications); // F16: @mention and reply notifications
app.use('/api/rankings', rankingRoutes); // F6: Candidate Ranking & Auto-Shortlisting
app.use('/api/talent-pool', talentPoolRoutes); // F15: Talent Pool & Past-Candidate Re-Matching

// System Health & Info
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    project: 'HireIQ - AI-Powered Recruitment & ATS',
    sprint: 'Sprint 1 to Sprint 4',
    features: [
      { id: 'F1', name: 'Job Requisition & Approval Workflow', author: 'Rashed Satter (24241101)' },
      { id: 'F2', name: 'Job Posting Management', author: 'Rashed Satter (24241101)' },
      { id: 'F4', name: 'Resume Parsing & Data Extraction', author: 'M M Tariqul Islam Siam (23101118)' },
      { id: 'F14', name: 'Candidate Profile, Search & History', author: 'M M Tariqul Islam Siam (23101118)' },
      { id: 'F5', name: 'AI Job-Match Scoring & Skill Gap Analysis', author: 'Rashed Satter (24241101)' },
      { id: 'F13', name: 'Automated Email Notification Engine', author: 'Mehrab Arefin (22301510)' },
      { id: 'F16', name: 'Hiring Team Collaboration & Internal Notes', author: 'M M Tariqul Islam Siam (23101118)' },
      { id: 'F6', name: 'Candidate Ranking & Auto-Shortlisting', author: 'M M Tariqul Islam Siam (23101118)' },
      { id: 'F15', name: 'Talent Pool & Past-Candidate Re-Matching', author: 'M M Tariqul Islam Siam (23101118)' }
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

// Serve Email Management UI explicitly (F13)
app.get('/email-manager', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'email-manager.html'));
});

// Unknown API routes return JSON instead of the HTML page
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API endpoint not found' });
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
    console.log(`  - F4: Resume Parsing (M M Tariqul Islam Siam)     `);
    console.log(`  - F14: Candidate Profiles (M M Tariqul Islam Siam)`);
    console.log(`  - F16: Team Notes (M M Tariqul Islam Siam)       `);
    console.log(`  - F6: Ranking & Shortlisting (M M Tariqul Islam Siam)`);
    console.log(`  - F15: Talent Pool (M M Tariqul Islam Siam)      `);
    console.log(`  - F5: AI Job-Match Scoring (Rashed Satter)        `);
    console.log(`  - F13: Automated Email Engine (Mehrab Arefin)     `);
    console.log(` Local URL: http://localhost:${PORT}                 `);
    console.log(` Requisitions UI: http://localhost:${PORT}/requisitions.html`);
    console.log(` Match Analysis UI: http://localhost:${PORT}/match-analysis.html`);
    console.log(` Email Engine UI: http://localhost:${PORT}/email-manager.html`);
    console.log(` Resume Parser UI: http://localhost:${PORT}/resumes.html`);
    console.log(` Candidates UI: http://localhost:${PORT}/candidates.html`);
    console.log(` Ranking UI: http://localhost:${PORT}/ranking.html`);
    console.log(` Talent Pool UI: http://localhost:${PORT}/talent-pool.html`);
    console.log(`====================================================`);
  });
}

module.exports = app;
