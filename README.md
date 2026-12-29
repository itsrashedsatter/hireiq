# HireIQ

### AI-Powered Recruitment & Applicant Tracking System (ATS)

**CSE470 – Software Engineering Project**  
**Group 10**

---

## Group Members

| Student ID | Name | Role / Focus | GitHub Profile |
| :---: | :---: | :---: | :---: |
| 24301191 | Saad Bin Shadi Srabon | Member 1 | [@NeatChain9-coder](https://github.com/NeatChain9-coder) |
| 23101118 | M M Tariqul Islam Siam | Member 2 | [@siamknowsnothing](https://github.com/siamknowsnothing) |
| 22301510 | Mehrab Arefin | Member 3 | [@Mehrab-Arefin](https://github.com/Mehrab-Arefin) |
| 24241101 | Rashed Satter | Member 4 | [@itsrashedsatter](https://github.com/itsrashedsatter) |

---

## Project Overview

**HireIQ** is an enterprise-grade, web-based recruitment and applicant tracking system designed to modernize end-to-end talent acquisition. Built strictly under the **Model-View-Controller (MVC)** architectural paradigm, HireIQ enables organizations to transition away from unstructured spreadsheets and disjointed email threads into an intelligent, data-driven hiring workflow.

The platform bridges hiring managers, recruiters, interview panels, and candidates:
- Hiring managers raise vacancy requests that flow through an approval workflow.
- Recruiters manage job postings with **weighted competency requirements**, source attribution, and automated deadline tracking.
- Candidates browse open positions and submit applications.
- An AI service parses uploaded resumes, extracts entities, and executes TF-IDF cosine similarity job-matching with skill gap analysis.
- Structured scorecards, Kanban pipeline stages, interview conflict detection, and tamper-resistant audit logs maintain institutional transparency.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (`public/`) |
| **Backend** | Node.js, Express.js (`server.js`, `routes/`, `controllers/`) |
| **Data Persistence** | JSON File Store (`config/database.js`, `data/*.json`) |
| **AI / ML Service (Planned)** | Python, FastAPI, spaCy, scikit-learn |
| **Email Automation** | Asynchronous Node.js Queue Service (`services/emailService.js`) / Google Apps Script |
| **Architecture** | MVC (Model-View-Controller) |

---

## 20 Core Features

| # | Feature | Description | Module |
|---|---|---|---|
| 1 | **Job Requisition & Approval Workflow** *(Sprint 2 - Rashed)* | Hiring managers submit vacancy requests with headcount, justification, and budget; HR approves, requests changes, or rejects with a reason. Only approved requisitions can become job postings. | HR / Planning |
| 2 | **Job Posting Management** *(Sprint 1 - Rashed)* | Recruiters create, edit, publish, pause, and close postings with weighted required skills, salary range, source tags, and automatic deadline closure. | Recruitment |
| 3 | **Candidate Application Portal** | Candidates browse and filter open roles, submit resumes/cover letters, and track real-time application status. | Portal |
| 4 | **Resume Parsing & Data Extraction** | AI microservice extracts contact details, skills, education, and experience from resumes using NLP. | AI / Engine |
| 5 | **AI Job-Match Scoring & Skill Gap Analysis** *(Sprint 3 - Rashed)* | Vectorized TF-IDF cosine similarity and custom weighted formula produce a 0–100 match score with green matched and red missing skill tags. | AI / Matching |
| 6 | **Candidate Ranking & Auto-Shortlisting** | Applicants ranked by match score; threshold auto-shortlists qualified candidates with bulk actions. | Screening |
| 7 | **Blind Screening Mode** | Hides candidate name, photo, gender, and contact info until shortlisting to eliminate bias. | Compliance |
| 8 | **Applicant Pipeline (Kanban) Management** | Interactive drag-and-drop board enforcing stage transitions (Applied → Screening → Interview → Offer → Hired). | Pipeline |
| 9 | **Interview Scheduling & Conflict Detection** | Calendar scheduling using interviewer availability, preventing double-booking of candidates or staff. | Interviews |
| 10 | **Interview Panel Scorecards & Feedback** | Multi-evaluator structured scorecards with weighted scoring; blind submission prevents peer bias. | Evaluation |
| 11 | **Candidate Comparison & Decision Support** | Side-by-side matrix of 2–4 candidates comparing scores, skill gaps, experience, and interviewer ratings. | Decision |
| 12 | **Offer Letter Generation & Response Tracking** | Automated PDF offer letter generation with secure signing/response link for candidates. | Offers |
| 13 | **Automated Email Notification Engine** *(Sprint 1 - Mehrab)* | Asynchronous queue-based notification dispatcher with customizable templates, variable interpolation, delivery audit trail, 1-click retry, and weekly HR digest. | Automation |
| 14 | **Candidate Profile, Search & History** | Unified candidate profiles tracking all historical applications, timeline events, and notes. | Talent CRM |
| 15 | **Talent Pool & Past-Candidate Re-Matching** | Archived talent pool matching previous applicants against newly published job requisitions. | Sourcing |
| 16 | **Hiring Team Collaboration & Internal Notes** | Team comments, private notes, and @mentions on candidate files visible only to hiring stakeholders. | Collaboration |
| 17 | **Recruiter Dashboard & Action Alerts** | KPI metrics, active pipeline summaries, today's interviews, and overdue action items. | Dashboard |
| 18 | **Recruitment Analytics & Reports** *(Sprint 4 - Rashed)* | Chart.js visualizations for time-to-hire per role, stage pass rates & funnel, and department-wise progress with date/department filters and CSV/PDF export. | Analytics |
| 19 | **Source Effectiveness & Cost-per-Hire Tracking** *(Sprint 4 - Rashed)* | Attribution tracking and spend ledger per source channel (LinkedIn, BDJobs, Referral, Career Page) calculating conversion rate and Cost-per-Hire with CSV export. | Finance |
| 20 | **Hiring Audit Trail & Activity Log** | Tamper-resistant log capturing stage movements, status alterations, and user actions. | Security |

---

## Individual Sprint Allocation (Group 10)

Each member completes **5 features across 4 sprints** (**Sprint 1**: 1 feature, **Sprint 2**: 1 feature, **Sprint 3**: 1 feature, **Sprint 4**: 2 features), ordered so that prerequisite features are implemented before dependent features.

### Member 1 – Saad Bin Shadi Srabon (ID: 24301191)
- **Sprint 1**: **F3: Candidate Application Portal**
- **Sprint 2**: **F20: Hiring Audit Trail & Activity Log**
- **Sprint 3**: **F7: Blind Screening Mode**
- **Sprint 4**: **F12: Offer Letter Generation & Offer Response Tracking**, **F17: Recruiter Dashboard & Pending-Action Alerts**

### Member 2 – M M Tariqul Islam Siam (ID: 23101118)
- **Sprint 1**: **F4: Resume Parsing & Data Extraction**
- **Sprint 2**: **F14: Candidate Profile, Search & History**
- **Sprint 3**: **F16: Hiring Team Collaboration & Internal Notes**
- **Sprint 4**: **F6: Candidate Ranking & Auto-Shortlisting**, **F15: Talent Pool & Past-Candidate Re-Matching**

### Member 3 – Mehrab Arefin (ID: 22301510)
- **Sprint 1**: **F13: Automated Email Notification Engine** *(Done)*
- **Sprint 2**: **F8: Applicant Pipeline (Kanban) Management**
- **Sprint 3**: **F9: Interview Scheduling & Conflict Detection**
- **Sprint 4**: **F10: Interview Panel Scorecards & Feedback Consolidation**, **F11: Candidate Comparison & Hiring Decision Support**

### Member 4 – Rashed Satter (ID: 24241101)
- **Sprint 1**: **F2: Job Posting Management** *(Done)*
- **Sprint 2**: **F1: Job Requisition & Approval Workflow** *(Done)*
- **Sprint 3**: **F5: AI Job-Match Scoring & Skill Gap Analysis** *(Done)*
- **Sprint 4**: **F19: Source Effectiveness & Cost-per-Hire Tracking** *(Done)*, **F18: Recruitment Analytics & Reports** *(Done)*

---

## Architecture & MVC Design

HireIQ strictly adheres to **Model-View-Controller (MVC)** principles:

```
hireiq/
├── server.js                     # Express server & static asset serving
├── config/
│   └── database.js               # JSON-based data persistence engine
├── data/
│   ├── requisitions.json              # Vacancy requisition records
│   ├── job_postings.json              # Job postings records
│   ├── job_skills.json                # Weighted required skills records
│   ├── parsed_resumes.json            # Parsed candidate resume records
│   ├── job_match_results.json         # AI job-match & skill gap results
│   ├── recruitment_applications.json  # Application stage & hire timestamps for analytics
│   └── source_costs.json              # Recruitment channel spend ledger (F19)
├── ai_service/
│   ├── scorer.py                      # Python scikit-learn TF-IDF cosine & weighted scorer
│   ├── main.py                        # FastAPI microservice wrapper (/match)
│   └── requirements.txt               # Python AI dependencies
├── services/
│   ├── aiClientService.js             # Bridge between Express controllers & Python AI service
│   └── emailService.js                # Asynchronous email queue service (F13)
├── models/
│   ├── JobPosting.js                  # Model: CRUD, filtering, search, auto-deadline closing
│   ├── JobSkill.js                    # Model: Weighted required skills (weights 1 to 5)
│   ├── JobMatchResult.js              # Model: AI match evaluations, metrics & skill gap storage
│   ├── Requisition.js                 # Model: Vacancy submission, HR review workflow, history
│   ├── SourceCost.js                  # Model: Channel spend CRUD, conversion rate & CPH (F19)
│   └── RecruitmentAnalytics.js        # Model: Time-to-hire, stage funnel & dept progress (F18)
├── controllers/
│   ├── jobPostingController.js        # Controller: Business logic, validation, status transitions
│   ├── jobMatchController.js          # Controller: F5 match scoring & batch job evaluation
│   ├── requisitionController.js       # Controller: Requisition workflow & approval validation
│   ├── sourceTrackingController.js    # Controller: F19 source effectiveness & CSV export
│   └── analyticsReportController.js   # Controller: F18 analytics reports & CSV export
├── routes/
│   ├── jobPostingRoutes.js            # Routes: /api/job-postings
│   ├── jobMatchRoutes.js              # Routes: /api/job-matches
│   ├── requisitionRoutes.js           # Routes: /api/requisitions
│   ├── sourceRoutes.js                # Routes: /api/source-roi
│   └── analyticsRoutes.js             # Routes: /api/analytics
├── public/
│   ├── index.html                     # View: Recruiter Job Posting Management & Candidate Portal
│   ├── requisitions.html              # View: Job Requisition & HR Approval Workflow (F1)
│   ├── match-analysis.html            # View: AI Job-Match Scoring & Skill Gap Analysis (F5)
│   ├── source-roi.html                # View: Source Effectiveness & Cost-per-Hire (F19)
│   ├── reports.html                   # View: Recruitment Analytics & Reports (F18)
│   ├── email-manager.html             # View: Automated Email Engine Dashboard (F13)
│   ├── css/
│   │   └── styles.css                 # View: Responsive styling and UI components
│   └── js/
│       ├── api.js                     # View/Helper: Frontend API service
│       ├── app.js                     # View/Helper: Reactive UI, modals, dynamic skills builder
│       ├── requisitions.js            # View/Helper: F1 Requisition submission & HR review UI
│       ├── match-analysis.js          # View/Helper: F5 Score cards, green/red skill tags & modal
│       ├── charts-helper.js           # View/Helper: Shared Chart.js + Canvas fallback renderer
│       ├── source-roi.js              # View/Helper: F19 Source ROI charts, spend modal & tables
│       └── reports.js                 # View/Helper: F18 Analytics charts, tables & CSV/PDF export
└── test/
    ├── test_f1.js                     # Automated verification suite for F1
    ├── test_f2.js                     # Automated verification suite for F2
    ├── test_f5.js                     # Automated verification suite for F5
    ├── test_f18.js                    # Automated verification suite for F18
    ├── test_f19.js                    # Automated verification suite for F19
    └── test_f13.js                    # Automated verification suite for F13
```

- **Models (`models/`)**: Encapsulate data access, schema validation, and lifecycle operations. Includes automatic checking and updating of postings that have reached their deadline date.
- **Views (`public/`)**: Clean HTML5/CSS3/Vanilla JS presentation views. Zero embedded server logic.
- **Controllers (`controllers/`)**: Handle HTTP requests, enforce business validation rules (required title/department/deadline, valid weight values, permissible status transitions), and return structured JSON responses.
- **Routes (`routes/`)**: Explicit endpoint mappings delegating directly to controller methods.

---

## Feature 18 & 19 (Sprint 4) Highlights: Analytics, Reports & Source ROI

**Assigned Member:** Rashed Satter (ID: 24241101) • Member 4

1. **Source Effectiveness & Cost-per-Hire Tracking (`F19` — `source-roi.html`)**:
   - Aggregates job postings, applications, hires, conversion rate, and channel spend across LinkedIn, BDJobs, Referral, and Company Career Page.
   - Includes a full Spend Ledger modal (Create / Edit / Delete spend items) that recalculates Cost-per-Hire (`Total Spend / Hires`) immediately and highlights the lowest Cost-per-Hire channel.
2. **Recruitment Analytics & Reports (`F18` — `reports.html`)**:
   - Interactive `Chart.js` dashboards displaying **Stage Pass Rates & Funnel**, **Average Time-to-Hire per Role (Days)**, and **Department-Wise Hiring Progress**.
   - Supports date range and department filters, multi-section **CSV Export**, and print-ready **PDF Export**.

---

## Feature 5 (Sprint 3) Highlights: AI Job-Match Scoring & Skill Gap Analysis

**Assigned Member:** Rashed Satter (ID: 24241101) • Member 4

1. **Python `scikit-learn` TF-IDF Cosine Similarity (`ai_service/scorer.py` & `main.py`)**:
   - Vectorizes resume text and job descriptions using `TfidfVectorizer` (unigrams + bigrams) and computes cosine similarity.
2. **Custom Weighted Scoring Formula (`0–100`)**:
   - Combines **Weighted Skills (`50%`)**, **TF-IDF Cosine Similarity (`20%`)**, **Experience (`20%`)**, and **Education (`10%`)**.
3. **Visual Skill Gap Analysis**:
   - Compares parsed candidate skills and resume text against `F2` weighted `JobSkill` requirements, rendering **green tags** for matched skills and **red tags** for missing skills.
4. **Batch Job Scoring & Custom Resume Testing**:
   - Evaluate all applicants for any job posting in one click or test any custom resume directly from `match-analysis.html`.

---


## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v18.x, v20.x, or v24.x)
- npm (v9.x or higher)

### Installation & Launch
```bash
# Clone the repository
git clone https://github.com/itsrashedsatter/hireiq.git
cd hireiq

# Install dependencies
npm install

# Start the application server
npm start
```

Open your browser and navigate to:
- Recruiter Job Posting Portal (F2): `http://localhost:8000`
- Job Requisition & Approval Workflow (F1): `http://localhost:8000/requisitions.html`
- AI Job-Match Scoring & Skill Gap Analysis (F5): `http://localhost:8000/match-analysis.html`
- Source Effectiveness & Cost-per-Hire Tracking (F19): `http://localhost:8000/source-roi.html`
- Recruitment Analytics & Reports (F18): `http://localhost:8000/reports.html`
- Email Engine & Audit Dashboard (F13): `http://localhost:8000/email-manager.html`

### Running Automated Verification Tests
```bash
# Run all implemented feature verification test suites
npm test

# Run Feature 1 (Job Requisition & Approval Workflow) verification
node test/test_f1.js

# Run Feature 2 (Job Posting Management) verification
node test/test_f2.js

# Run Feature 5 (AI Job-Match Scoring & Skill Gap Analysis) verification
node test/test_f5.js

# Run Feature 18 (Recruitment Analytics & Reports) verification
node test/test_f18.js

# Run Feature 19 (Source Effectiveness & Cost-per-Hire) verification
node test/test_f19.js

# Run Feature 13 (Automated Email Notification Engine) verification
node test/test_f13.js
```

---

## Git Workflow & Branching Strategy

- `main` branch maintains clean, production-ready releases.
- Individual member feature branches are integrated via Pull Requests.
- Commit conventions follow standard Semantic Commit guidelines:
  - `feat: add job posting management and weighted skills (F2)`
  - `fix: resolve deadline auto-close comparison edge case`
  - `docs: update SRS mapping and README documentation`

---

## License & Course Compliance
Developed for BRAC University CSE470 (Software Engineering). All rights reserved by Group 10.
