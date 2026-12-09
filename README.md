# HireIQ

### AI-Powered Recruitment & Applicant Tracking System (ATS)

**CSE470 – Software Engineering Project**  
**Group 10**

---

## Group Members

| Student ID | Name | Role / Focus | GitHub Profile |
| :---: | :---: | :---: | :---: |
| 24241101 | Rashed Satter | Member 4  | [@itsrashedsatter](https://github.com/itsrashedsatter) |
| 24301191 | Saad Bin Shadi Srabon | Member 1 | [@NeatChain9-coder](https://github.com/NeatChain9-coder) |
| 22301510 | Mehrab Arefin | Member 3 | [@Mehrab-Arefin](https://github.com/Mehrab-Arefin) |
| 23101118 | M M Tariqul Islam Siam | Member 2 | [@siamknowsnothing](https://github.com/siamknowsnothing) |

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

## 20 Core Features

| # | Feature | Description | Module |
|---|---|---|---|
| 1 | **Job Requisition & Approval Workflow** *(Sprint 2 - Rashed)* | Hiring managers submit vacancy requests with headcount, justification, and budget; HR approves, requests changes, or rejects with a reason. Only approved requisitions can become job postings. | HR / Planning |
| 2 | **Job Posting Management** *(Sprint 1 - Rashed)* | Recruiters create, edit, publish, pause, and close postings with weighted required skills, salary range, source tags, and automatic deadline closure. | Recruitment |
| 3 | **Candidate Application Portal** | Candidates browse and filter open roles, submit resumes/cover letters, and track real-time application status. | Portal |
| 4 | **Resume Parsing & Data Extraction** | AI microservice extracts contact details, skills, education, and experience from resumes using NLP. | AI / Engine |
| 5 | **AI Job-Match Scoring & Skill Gap Analysis** | Vectorized TF-IDF cosine similarity and custom weighted formula produce a 0–100 match score with skill tags. | AI / Matching |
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
| 18 | **Recruitment Analytics & Reports** | Time-to-hire, funnel conversion rates, department breakdowns, and CSV export. | Analytics |
| 19 | **Source Effectiveness & Cost-per-Hire Tracking** | Attribution tracking per source channel (LinkedIn, BDJobs, Referral) against recruitment budget. | Finance |
| 20 | **Hiring Audit Trail & Activity Log** | Tamper-resistant log capturing stage movements, status alterations, and user actions. | Security |

---

## Individual Sprint Allocation (Group 10)

Each member completes **5 features across 4 sprints** (**Sprint 1**: 1 feature, **Sprint 2**: 1 feature, **Sprint 3**: 1 feature, **Sprint 4**: 2 features), ordered so that prerequisite features are implemented before dependent features.

### Member 4 – Rashed Satter (ID: 24241101)
- **Sprint 1**: **F2: Job Posting Management** *(Done)*
- **Sprint 2**: **F1: Job Requisition & Approval Workflow** *(Done)*
- **Sprint 3**: **F5: AI Job-Match Scoring & Skill Gap Analysis**
- **Sprint 4**: **F19: Source Effectiveness & Cost-per-Hire Tracking**, **F18: Recruitment Analytics & Reports**

### Member 1 – Saad Bin Shadi Srabon (ID: 24301191)
- **Sprint 1**: **F3: Candidate Application Portal**
- **Sprint 2**: **F20: Hiring Audit Trail & Activity Log**
- **Sprint 3**: **F7: Blind Screening Mode**
- **Sprint 4**: **F12: Offer Letter Generation & Offer Response Tracking**, **F17: Recruiter Dashboard & Pending-Action Alerts**

### Member 2 – M M Tariqul Islam Siam (ID: 23101118)
- **Sprint 1**: **F4: Resume Parsing & Data Extraction** *(Done)*
- **Sprint 2**: **F14: Candidate Profile, Search & History** *(Done)*
- **Sprint 3**: **F16: Hiring Team Collaboration & Internal Notes**
- **Sprint 4**: **F6: Candidate Ranking & Auto-Shortlisting**, **F15: Talent Pool & Past-Candidate Re-Matching**

### Member 3 – Mehrab Arefin (ID: 22301510)
- **Sprint 1**: **F13: Automated Email Notification Engine** *(Done)*
- **Sprint 2**: **F8: Applicant Pipeline (Kanban) Management**
- **Sprint 3**: **F9: Interview Scheduling & Conflict Detection**
- **Sprint 4**: **F10: Interview Panel Scorecards & Feedback Consolidation**, **F11: Candidate Comparison & Hiring Decision Support**

---

## Architecture & MVC Design

HireIQ strictly adheres to **Model-View-Controller (MVC)** principles:

```
hireiq/
├── server.js                     # Express server & static asset serving
├── config/
│   └── database.js               # JSON-based data persistence engine
├── data/
│   ├── requisitions.json         # Vacancy requisition records
│   ├── job_postings.json         # Job postings records
│   ├── job_skills.json           # Weighted required skills records
│   ├── resumes.json              # F4: Parsed resume records (seeded samples)
│   ├── candidates.json           # F14: Unified candidate profiles
│   ├── applications.json         # F14: Candidate ↔ job applications with stage history
│   ├── candidate_events.json     # F14: Candidate timeline (history) events
│   ├── id_counters.json          # F4/F14: Last id issued per record type (ids are never reused)
│   └── skills_taxonomy.json      # F4: Canonical skills + aliases used for skill extraction
├── models/
│   ├── JobPosting.js             # Model: CRUD, filtering, search, auto-deadline closing
│   ├── JobSkill.js               # Model: Weighted required skills (weights 1 to 5)
│   ├── Requisition.js            # Model: Vacancy submission, HR review workflow, history
│   ├── Resume.js                 # F4 Model: Store, filter, correct, re-parse resumes
│   ├── Candidate.js              # F14 Model: Profiles, matching, search, edits, merge
│   ├── Application.js            # F14 Model: Minimal applications + stage history (extended by F3/F8)
│   └── CandidateEvent.js         # F14 Model: Timeline events (other features can record events)
├── middleware/
│   └── currentUser.js            # Who is acting (req.actor), recorded in candidate history
├── services/
│   ├── textExtractor.js          # F4: PDF / DOCX / TXT → plain text
│   └── resumeParser.js           # F4: Information-extraction engine (contact, skills, education, experience)
├── controllers/
│   ├── jobPostingController.js   # Controller: Business logic, validation, status transitions
│   ├── requisitionController.js  # Controller: Requisition workflow & approval validation
│   ├── resumeController.js       # F4 Controller: Upload/parse validation & responses
│   └── candidateController.js    # F14 Controller: Search, profile, edits, applications, merge
├── routes/
│   ├── jobPostingRoutes.js       # Routes: /api/job-postings
│   ├── requisitionRoutes.js      # Routes: /api/requisitions
│   ├── resumeRoutes.js           # F4 Routes: /api/resumes (multipart upload via multer)
│   └── candidateRoutes.js        # F14 Routes: /api/candidates, /api/applications
├── public/
│   ├── index.html                # View: Recruiter Job Posting Management & Candidate Portal View
│   ├── requisitions.html         # View: Job Requisition & HR Approval Workflow (F1)
│   ├── email-manager.html        # View: Automated Email Engine Dashboard (F13)
│   ├── resumes.html              # F4 View: Resume upload, parsed data, review & correct
│   ├── candidates.html           # F14 View: Candidate search, profile, applications, history
│   ├── css/
│   │   ├── styles.css            # View: Responsive styling and UI components
│   │   ├── resumes.css           # F4 View: Resume parser page styles
│   │   └── candidates.css        # F14 View: Candidate page styles
│   └── js/
│       ├── api.js                # View/Helper: Frontend API service
│       ├── app.js                # View/Helper: Reactive UI, modals, dynamic skills builder
│       ├── requisitions.js       # View/Helper: F1 Requisition submission & HR review UI
│       ├── resumeApi.js          # F4 View/Helper: Resume API service
│       ├── resumes.js            # F4 View/Helper: Upload, details modal, corrections
│       ├── candidateApi.js       # F14 View/Helper: Candidate API service
│       └── candidates.js         # F14 View/Helper: Filters, profile tabs, stage updates, merge
├── uploads/                      # F4: Uploaded resume files (git-ignored, created at runtime)
└── test/
    ├── test_f1.js                # Automated verification suite for F1
    ├── test_f2.js                # Automated verification suite for F2
    ├── test_f4.js                # Automated verification suite for F4 (77 checks)
    ├── test_f13.js               # Automated verification suite for F13
    ├── test_f14.js               # Automated verification suite for F14 (84 checks)
    ├── helpers/openJobs.js       # Keeps the seed jobs open during tests (their deadlines pass in real time)
    ├── helpers/dataSnapshot.js   # Restores data/ after a test run
    └── fixtures/                 # F4: Sample resumes (TXT, DOCX, PDF) with fictional data
```

- **Models (`models/`)**: Encapsulate data access, schema validation, and lifecycle operations. Includes automatic checking and updating of postings that have reached their deadline date.
- **Views (`public/`)**: Clean HTML5/CSS3/Vanilla JS presentation views. Zero embedded server logic.
- **Controllers (`controllers/`)**: Handle HTTP requests, enforce business validation rules (required title/department/deadline, valid weight values, permissible status transitions), and return structured JSON responses.
- **Routes (`routes/`)**: Explicit endpoint mappings delegating directly to controller methods.

---

## Feature 2 (Sprint 1) Highlights: Job Posting Management

1. **Requisition-Linked or Standalone Creation**:
   - Recruiters can select an approved vacancy requisition (e.g., `REQ-101`) to automatically populate title, department, and budget.
   - Alternatively, recruiters can author standalone postings directly.
2. **Dynamic Weighted Required Skills Builder**:
   - Recruiters can add any number of required skills and assign each an importance weight from **1 to 5** (1: Basic / Nice-to-have, 2: Familiar, 3: Competent, 4: Advanced, 5: Critical / Must-have).
   - These skill weights directly feed into Sprint 3's AI Match Scoring algorithm (F5).
3. **Application Deadline & Auto-Close Logic**:
   - Every posting carries an application deadline date.
   - When the deadline passes, the system **automatically flags and transitions the posting to `Closed` status**, preventing overdue applications while displaying an audit badge.
4. **Lifecycle Status Management**:
   - Easy status transitions between `Published` (Active), `Paused` (Temporarily on hold), and `Closed` (Ended).
5. **Real-time Search & Multi-facet Filtering**:
   - Instant search across job title, department, skills, and source channels.
   - Filter by status, department, experience level, and source tag.
6. **Candidate Career View Toggle**:
   - Preview mode showing how active openings appear to public applicants.

---

## Feature 13 (Sprint 1) Highlights: Automated Email Notification Engine

**Assigned Member:** Mehrab Arefin (ID: 22301510) • Member 3

1. **8 Core Recruitment Event Templates**:
   - `application_received`: Auto-acknowledgment with application ID and tracking link.
   - `candidate_shortlisted`: Positive notification with AI match score and next-step briefings.
   - `interview_invite`: Structured invitation with date, time, mode, panel members, and meeting link.
   - `interview_updated`: Rescheduling notice with modified timings and conflict notes.
   - `candidate_rejected`: Respectful rejection notice with talent pool retention option.
   - `offer_letter`: Formal offer notice with compensation, deadline, and secure signing URL.
   - `candidate_hired`: Onboarding welcome notice with reporting manager attribution.
   - `weekly_hr_digest`: High-level operational digest summarizing metrics for HR leadership.
2. **Template Customizer & Live Variable Preview Engine**:
   - Admins can customize email subjects and HTML bodies directly from the UI.
   - Clickable variable pills (`{{candidate_name}}`, `{{job_title}}`, etc.) enable easy variable insertion.
   - Live rendered preview pane renders substitutions in real time.
3. **Asynchronous Non-Blocking Queue Processor**:
   - Integrated in `services/emailService.js`.
   - Incoming email requests are instantly logged as `Queued` and processed in the background without freezing caller threads.
4. **Resilient Failure Handling & Automatic Retries**:
   - Handles network and mailer exceptions gracefully.
   - Re-attempts delivery up to `max_attempts = 3` before marking permanent failure.
5. **Delivery Audit Trail & 1-Click Manual Retry**:
   - Full transactional tracking in `email_logs.json` with delivery timestamps and error stack traces.
   - 1-Click "Retry" button on the UI allows instant re-dispatch with optional destination correction.
6. **Scheduled Weekly HR Digest**:
   - Compiles live data from `JobPosting` metrics and dispatches an executive overview to HR managers.
7. **Cross-Member Service Integration Layer**:
   - Teammates trigger notifications via single-line helper methods (`emailService.triggerApplicationReceived({...})`).

---

## Feature 4 (Sprint 1) Highlights: Resume Parsing & Data Extraction

*Owner: M M Tariqul Islam Siam (23101118)* · UI: `http://localhost:8000/resumes.html`

1. **Multi-format Upload**:
   - Recruiters upload **PDF, DOCX or TXT** resumes (max 5 MB) by drag-and-drop, or paste resume text.
   - Text is extracted with `pdf-parse` (PDF) and `mammoth` (DOCX, keeping list bullets). Legacy `.doc`, images and corrupt files are rejected with a clear message.
   - A resume can optionally be linked to the job posting it was submitted for (F2).
2. **Rule-based NLP Information Extraction** (`services/resumeParser.js`):
   - **Section segmentation** — recognises ~80 heading variants (Summary, Experience, Education, Skills, Projects, Certifications, …).
   - **Contact** — name, email, phone (Bangladeshi numbers normalised to `+880…`), location, LinkedIn, GitHub and portfolio links.
   - **Skills** — dictionary (gazetteer) matching against `data/skills_taxonomy.json` (106 canonical skills with aliases, e.g. `nodejs` → `Node.js`). Each skill records its category, mention count and whether it was listed in the Skills section. Unknown items are kept as *unrecognized skills* for review.
   - **Education** — degree and level (SSC/HSC/O-A Level → PhD), field of study, institution, years and CGPA with scale.
   - **Experience** — job title vs. company classification, date ranges in many formats (`Jan 2023 – Present`, `02/2020 to 07/2022`, `2019 - 2021`), duration per role, and **total years of experience with overlapping jobs merged**.
3. **Confidence Scoring & Review Queue**:
   - Every field gets a confidence score; overall confidence below **60%** puts the resume in **Needs Review**.
   - Warnings explain problems (e.g. no email found, likely scanned image).
4. **Recruiter Review & Correction**:
   - Recruiters can fix contact details, skills (with taxonomy autocomplete), experience and education. Saving marks the resume **Verified**.
   - **Re-parse** re-runs the engine on the original file (e.g. after improving the parser); the original file can be downloaded.
5. **Bias-aware by design**:
   - Personal attributes common in local CVs (date of birth, religion, marital status, father's name, etc.) are **never extracted** into structured fields and are excluded from matching text.
   - `GET /api/resumes/:id?view=blind` returns a redacted profile (name, contact, pronouns and personal-attribute lines removed) — the integration point for **F7 Blind Screening**.
6. **Stable output contract for later features**:
   - Every parsed resume follows `schema_version: 1` and includes `match_input.skill_names` and `match_input.keywords_text`, ready for **F5 TF-IDF matching**, **F6 ranking** and **F15 talent-pool re-matching**.

### F4 API Endpoints

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| `POST` | `/api/resumes/upload` | Upload a file (`multipart/form-data`, field `resume`, optional `job_posting_id`) and parse it |
| `POST` | `/api/resumes/parse-text` | Parse pasted text `{ text, job_posting_id? }` |
| `GET` | `/api/resumes` | List parsed resumes. Filters: `search`, `skill`, `status`, `job_posting_id`, `min_experience` |
| `GET` | `/api/resumes/metrics` | Totals by status, average confidence, top skills |
| `GET` | `/api/resumes/skills/taxonomy` | Canonical skill list |
| `GET` | `/api/resumes/:id` | Full parsed record (`?view=blind` for redacted view) |
| `GET` | `/api/resumes/:id/file` | Download the original file |
| `PUT` | `/api/resumes/:id` | Save recruiter corrections (marks `Verified`) |
| `POST` | `/api/resumes/:id/reparse` | Re-run the parser on the original |
| `DELETE` | `/api/resumes/:id` | Delete the record and its uploaded file |

### Parsed Resume Schema (v1, abridged)

```json
{
  "schema_version": 1,
  "contact": { "name": "", "email": "", "phone": "", "location": "", "linkedin": "", "github": "", "portfolio": "" },
  "summary": "",
  "skills": [{ "name": "Node.js", "category": "Backend", "mentions": 6, "in_skills_section": true, "confidence": 1 }],
  "unrecognized_skills": ["Postman"],
  "education": [{ "degree": "B.Sc.", "level": "Bachelors", "field": "Computer Science and Engineering", "institution": "BRAC University", "start_year": 2016, "end_year": 2020, "grade": { "value": 3.62, "scale": 4 } }],
  "highest_education": { "degree": "B.Sc.", "level": "Bachelors" },
  "experience": [{ "title": "Software Engineer", "company": "Brain Station 23 Ltd", "start_date": "2023-01", "end_date": "Present", "duration_months": 47, "description": [] }],
  "total_experience_years": 6.8,
  "projects": [], "certifications": [], "awards": [], "languages": [],
  "confidence": { "overall": 0.94, "fields": { "name": 0.9, "email": 1, "skills": 1 } },
  "warnings": [],
  "match_input": { "skill_names": ["Node.js"], "keywords_text": "..." }
}
```

> **Limitations:** scanned/image-only PDFs need OCR (not included; they are flagged with a warning), and the rule-based extractor works best with English resumes that use common section headings. Low-confidence results are routed to the review queue instead of being trusted blindly.

---

## Feature 14 (Sprint 2) Highlights: Candidate Profile, Search & History

*Owner: M M Tariqul Islam Siam (23101118)* · UI: `http://localhost:8000/candidates.html`

1. **One profile per person**:
   - Every resume parsed by F4 is linked to a candidate. A resume with the **same email (any case) or phone number** as an existing candidate is attached to that profile, so repeat applicants keep one history.
   - The profile's headline, skills, education and experience come from the **latest resume**. Fields a recruiter edits by hand are **locked** (🔒) and are not overwritten by later resumes; they can be restored from the resume with one click.
2. **Candidate search**:
   - Keyword search across name, email, skills, tags, job titles, companies, universities and summary. Every word must match; matches in the name, skills and tags rank highest.
   - Filters: required skills (all must match), experience range, minimum education level, application stage, job applied to, tag and location. Sort by best match, recent activity, experience or name, with pagination.
3. **Application history**:
   - A resume uploaded for a job creates an **application** (stage `Applied`). Resubmitting to the same job updates it instead of creating a duplicate.
   - Recruiters can add a candidate to another job and move applications between stages (`Applied → Screening → Interview → Offer → Hired`, or `Rejected` / `Withdrawn`) with an optional reason. Every change is kept in the stage history.
   - *This Application model is intentionally minimal; F3 (Candidate Portal) and F8 (Kanban pipeline) will extend it.*
4. **Timeline**:
   - Everything that happens to a candidate is recorded with who did it and when: profile created, resumes added/corrected/removed, applications, stage changes, edits, tags and merges. It can be filtered by type.
   - Other features can add their own events through `CandidateEvent.record()` (F16, planned for Sprint 3, will use this for notes).
5. **Tags, duplicates and merge**:
   - Free-form tags (e.g. *Referral*, *Remote*) for grouping candidates.
   - Profiles with the same name, phone or LinkedIn are flagged as **possible duplicates**; merging moves resumes, applications and history into one profile.
6. **Metrics**: total candidates, new in the last 30 days, repeat applicants, open applications, applications by stage, top skills and tags.
7. **Safeguards**:
   - Record ids (`RES-`, `CAN-`, `APP-`, `EVT-`) are **never reused** after a delete or merge, so history always points at the right record (`config/ids.js`).
   - A shared phone number links two resumes only when the **first names also match**, since families often share one number.
   - A profile **remembers every email** it has used, so a resume sent from an older address still finds it. Two profiles can never share an email: correcting a resume or profile to another candidate's email is refused with a prompt to merge.
   - **Closed** job postings no longer accept new applications (they stay visible in filters).
   - Search rejects an impossible experience range, shows the last page when asked for a page past the end, and treats tags that differ only in capitals as one tag.

### F14 API Endpoints

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| `GET` | `/api/candidates` | Search. Params: `search`, `skills` (comma list), `min_experience`, `max_experience`, `education_level`, `stage`, `job_posting_id`, `tag`, `location`, `sort` (`relevance`/`recent`/`experience`/`name`), `page`, `limit` |
| `GET` | `/api/candidates/metrics` | Counts, stages, top skills, tags, locations |
| `GET` | `/api/candidates/:id` | Full profile with resumes, applications and timeline |
| `PUT` | `/api/candidates/:id` | Edit contact fields, headline, summary, tags (locks edited fields) |
| `POST` | `/api/candidates/:id/unlock` | Restore locked fields from the latest resume `{ fields: [...] }` |
| `GET` | `/api/candidates/:id/timeline` | History, optional `?type=` |
| `GET` | `/api/candidates/:id/duplicates` | Possible duplicate profiles |
| `POST` | `/api/candidates/:id/merge` | Merge `{ source_id }` into this profile |
| `POST` | `/api/candidates/:id/applications` | Add the candidate to a job `{ job_posting_id }` |
| `GET` | `/api/applications/:id` | Application with stage history and resume summary |
| `PATCH` | `/api/applications/:id/stage` | Change stage `{ stage, reason? }` |

---

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) v20.16+ or v22.3+ (required by the PDF parser used in F4)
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
- Email Engine & Audit Dashboard (F13): `http://localhost:8000/email-manager.html`
- Resume Parser (F4): `http://localhost:8000/resumes.html`
- Candidate Profiles & Search (F14): `http://localhost:8000/candidates.html`

### Running Automated Verification Tests
```bash
# Run all implemented feature verification test suites
npm test

# Run Feature 1 (Job Requisition & Approval Workflow) verification
node test/test_f1.js

# Run Feature 2 (Job Posting Management) verification
node test/test_f2.js

# Run Feature 4 (Resume Parsing & Data Extraction) verification
node test/test_f4.js

# Run Feature 13 (Automated Email Notification Engine) verification
node test/test_f13.js
```

The F4 suite (77 checks) covers the parser engine (contact, skills, education, experience, overlap-merged experience totals, privacy/blind redaction, low-confidence handling) and the REST API (PDF/DOCX/TXT upload, validation errors, filters, blind view, corrections, re-parse, download and delete). It restores `data/` and removes uploaded files when it finishes.

```bash
npm run test:f14   # or: node test/test_f14.js
```
The F14 suite (84 checks) covers search (keywords, every filter, sorting, pagination), profiles and timelines, linking new resumes by email/phone, resubmissions, edits with locked fields, tags, applications and stage changes, syncing with resume corrections/deletions, duplicate detection and merging, metrics, and the safeguards above.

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
