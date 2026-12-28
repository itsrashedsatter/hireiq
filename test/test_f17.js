process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const http = require('http');
const app = require('../server');

let server;
const PORT = 3477;

const DATA_DIR = path.join(__dirname, '..', 'data');
const JOBS_FILE = path.join(DATA_DIR, 'job_postings.json');
const APPS_FILE = path.join(DATA_DIR, 'applications.json');
const OFFERS_FILE = path.join(DATA_DIR, 'offer_letters.json');
const INTERVIEWS_FILE = path.join(DATA_DIR, 'interviews.json');
const SCORECARDS_FILE = path.join(DATA_DIR, 'scorecards.json');

function request(method, reqPath, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: PORT,
      path: reqPath,
      method,
      headers: { 'Content-Type': 'application/json' }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function formatLocalDateOffset(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isoHoursAgo(hours) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

async function runTests() {
  console.log('--- Starting HireIQ F17 (Recruiter Dashboard & Pending-Action Alerts) Verification Suite ---');

  const backupJobs = fs.readFileSync(JOBS_FILE, 'utf-8');
  const backupApps = fs.readFileSync(APPS_FILE, 'utf-8');
  const backupOffers = fs.readFileSync(OFFERS_FILE, 'utf-8');
  const backupInterviews = fs.readFileSync(INTERVIEWS_FILE, 'utf-8');
  const backupScorecards = fs.readFileSync(SCORECARDS_FILE, 'utf-8');

  server = app.listen(PORT);

  try {
    // 1. Health check attribution
    const health = await request('GET', '/api/health');
    assert(health.status === 200, 'Health check should return 200');
    const f17 = health.body.features.find(f => f.id === 'F17');
    assert(f17 && f17.name.includes('Dashboard'), 'F17 feature entry missing in /api/health');
    console.log('✓ Health check F17 registered:', f17.name);

    // 2. Dashboard HTML route returns HTTP 200
    const pageRes = await request('GET', '/dashboard');
    assert(pageRes.status === 200, 'GET /dashboard must return HTTP 200');
    assert(
      typeof pageRes.raw === 'string' &&
      pageRes.raw.includes('Recruiter Dashboard') &&
      pageRes.raw.includes('/blind-screening') &&
      pageRes.raw.includes('/offers') &&
      pageRes.raw.includes('/portal'),
      'GET /dashboard must serve dashboard.html with quick links to /blind-screening, /offers, and /portal'
    );
    console.log('✓ GET /dashboard returned HTTP 200 with expected dashboard UI');

    // 3. Starter data verification via GET /api/dashboard/summary
    const starterRes = await request('GET', '/api/dashboard/summary');
    assert(starterRes.status === 200 && starterRes.body.success, 'GET /api/dashboard/summary must return 200');
    const starter = starterRes.body.data;

    const jobs = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf-8'));
    const apps = JSON.parse(fs.readFileSync(APPS_FILE, 'utf-8'));
    const expectedActiveJobs = jobs.filter(j => j.status === 'Published').length;
    const expectedShortlisted = apps.filter(a => ['Shortlisted', 'Interview', 'Offer', 'Hired'].includes(a.status)).length;

    assert(starter.kpis.active_jobs === expectedActiveJobs, `active_jobs mismatch: expected ${expectedActiveJobs}, got ${starter.kpis.active_jobs}`);
    assert(starter.kpis.total_applicants === apps.length, `total_applicants mismatch: expected ${apps.length}, got ${starter.kpis.total_applicants}`);
    assert(starter.kpis.shortlisted_count === expectedShortlisted, `shortlisted_count mismatch: expected ${expectedShortlisted}, got ${starter.kpis.shortlisted_count}`);
    assert(typeof starter.kpis.todays_interviews_count === 'number', 'todays_interviews_count must be numeric');
    assert(typeof starter.kpis.pending_feedback_count === 'number', 'pending_feedback_count must be numeric');
    console.log('✓ Starter KPI summary accurate:', starter.kpis);

    // 4. Verify applicants-per-role breakdown accuracy
    assert(Array.isArray(starter.applicants_per_role) && starter.applicants_per_role.length === jobs.length, 'applicants_per_role must include every job posting');
    const job1001Row = starter.applicants_per_role.find(r => r.job_id === 'JOB-1001');
    const job1001Apps = apps.filter(a => a.job_posting_id === 'JOB-1001');
    assert(job1001Row && job1001Row.title === 'Senior Full Stack Engineer' && job1001Row.department === 'Engineering', 'JOB-1001 breakdown metadata mismatch');
    assert(job1001Row.total_applicants === job1001Apps.length, 'JOB-1001 total_applicants mismatch');
    assert(
      job1001Row.shortlisted_count === job1001Apps.filter(a => ['Shortlisted', 'Interview', 'Offer', 'Hired'].includes(a.status)).length,
      'JOB-1001 shortlisted_count mismatch'
    );
    console.log(`✓ Applicants-per-role breakdown verified (${starter.applicants_per_role.length} roles; JOB-1001 has ${job1001Row.total_applicants} applicants, ${job1001Row.shortlisted_count} shortlisted)`);

    // 5. Verify all 3 alert categories trigger on starter data
    assert(starter.alerts.grouped.overdue_applications.length >= 1, 'Starter data must trigger overdue_applications (>7d) alerts');
    assert(starter.alerts.grouped.pending_scorecards.length >= 1, 'Starter data must trigger pending_scorecards (>2d) alerts');
    assert(starter.alerts.grouped.expiring_offers.length >= 1, 'Starter data must trigger expiring_offers alerts');
    console.log('✓ All 3 alert categories trigger out of the box:', starter.alerts.counts);

    // 6. Seed date-relative records to verify exact boundary thresholds on any calendar date
    const todayStr = formatLocalDateOffset(0);
    const inTwoDaysStr = formatLocalDateOffset(2);
    const inFifteenDaysStr = formatLocalDateOffset(15);

    const testApps = JSON.parse(backupApps);
    // Ensure APP-2008 is fresh (2 days old -> should NOT be flagged)
    const app2008 = testApps.find(a => a.id === 'APP-2008');
    if (app2008) {
      app2008.applied_at = isoHoursAgo(48);
      app2008.updated_at = isoHoursAgo(48);
    }
    // Add an explicitly 10-day untouched Applied application
    testApps.push({
      id: 'APP-9001',
      job_posting_id: 'JOB-1001',
      candidate_id: 'CAN-1001',
      candidate_name: 'Stale Applicant Test',
      candidate_email: 'stale.test@example.com',
      candidate_phone: '+8801700009001',
      resume_file_name: 'Stale_CV.pdf',
      status: 'Applied',
      applied_at: isoHoursAgo(10 * 24),
      updated_at: isoHoursAgo(10 * 24),
      status_history: []
    });
    fs.writeFileSync(APPS_FILE, JSON.stringify(testApps, null, 2), 'utf-8');

    const testInterviews = JSON.parse(backupInterviews);
    // Guarantee a dynamic interview for today, a >2d pending completed interview, and a <2d recent completed interview
    testInterviews.push(
      {
        id: 'INT-9001',
        application_id: 'APP-2003',
        job_posting_id: 'JOB-1001',
        candidate_id: 'CAN-1003',
        candidate_name: 'Farhan Chowdhury',
        round_name: 'Dynamic Today Verification Panel',
        interview_date: todayStr,
        start_time: '09:30',
        end_time: '10:15',
        mode: 'Online',
        panelists: ['Alex Morgan'],
        status: 'Scheduled',
        completed_at: null
      },
      {
        id: 'INT-9002',
        application_id: 'APP-2004',
        job_posting_id: 'JOB-1002',
        candidate_id: 'CAN-1004',
        candidate_name: 'Samira Islam',
        round_name: 'Recent Completed Round (<2d)',
        interview_date: formatLocalDateOffset(-1),
        start_time: '11:00',
        end_time: '12:00',
        mode: 'Online',
        panelists: ['Elena Rostova'],
        status: 'Completed',
        completed_at: isoHoursAgo(18)
      }
    );
    fs.writeFileSync(INTERVIEWS_FILE, JSON.stringify(testInterviews, null, 2), 'utf-8');

    const testOffers = JSON.parse(backupOffers);
    // Add an Approved offer expiring in 2 days (MUST alert) and an Approved offer expiring in 15 days (must NOT alert)
    testOffers.push(
      {
        id: 'OFR-9001',
        application_id: 'APP-2009',
        candidate_id: 'CAN-1009',
        job_id: 'JOB-1001',
        role: 'Senior Full Stack Engineer',
        salary: '$112,000 / year',
        start_date: formatLocalDateOffset(30),
        expiry_date: inTwoDaysStr,
        status: 'Approved',
        secure_token: 'test_token_expiring_9001',
        created_by: 'Rashed Satter',
        approved_by: 'Elena Rostova',
        approved_at: isoHoursAgo(24),
        responded_at: null,
        rejection_reason: null,
        created_at: isoHoursAgo(48),
        updated_at: isoHoursAgo(24)
      },
      {
        id: 'OFR-9002',
        application_id: 'APP-2012',
        candidate_id: 'CAN-1012',
        job_id: 'JOB-1006',
        role: 'Talent Acquisition Specialist',
        salary: '$55,000 / year',
        start_date: formatLocalDateOffset(45),
        expiry_date: inFifteenDaysStr,
        status: 'Approved',
        secure_token: 'test_token_safe_9002',
        created_by: 'Rashed Satter',
        approved_by: 'Elena Rostova',
        approved_at: isoHoursAgo(12),
        responded_at: null,
        rejection_reason: null,
        created_at: isoHoursAgo(24),
        updated_at: isoHoursAgo(12)
      }
    );
    fs.writeFileSync(OFFERS_FILE, JSON.stringify(testOffers, null, 2), 'utf-8');

    const dynRes = await request('GET', '/api/dashboard/summary');
    assert(dynRes.status === 200 && dynRes.body.success, 'Dynamic summary request should succeed');
    const dyn = dynRes.body.data;

    // 6a. Overdue applications (>7 days)
    const overdueIds = dyn.alerts.grouped.overdue_applications.map(a => a.reference_id);
    assert(overdueIds.includes('APP-2001') && overdueIds.includes('APP-9001'), 'Overdue Applied/Screening applications (>7d) must be flagged');
    assert(!overdueIds.includes('APP-2008'), 'Fresh application (<=7d) APP-2008 must NOT be flagged as overdue');
    assert(!overdueIds.includes('APP-2003'), 'Shortlisted application APP-2003 must NOT be flagged as untouched');
    console.log('✓ Overdue application threshold (>7d) verified:', overdueIds.join(', '));

    // 6b. Pending scorecards (>2 days)
    const scorecardIds = dyn.alerts.grouped.pending_scorecards.map(a => a.reference_id);
    assert(scorecardIds.includes('INT-1004') && scorecardIds.includes('INT-1005'), 'Completed interviews missing submitted scorecards >2d (including Draft) must be flagged');
    assert(!scorecardIds.includes('INT-1006'), 'Completed interview INT-1006 with Submitted scorecard must NOT be flagged');
    assert(!scorecardIds.includes('INT-9002'), 'Recently completed interview (<2d) INT-9002 must NOT trigger >2d alert');
    assert(dyn.kpis.pending_feedback_count >= scorecardIds.length + 1, 'pending_feedback_count should include both overdue and recent unsubmitted interviews');
    console.log('✓ Pending scorecard threshold (>2d) verified:', scorecardIds.join(', '));

    // 6c. Expiring offers (<=3 days or expired & unresponded)
    const offerIds = dyn.alerts.grouped.expiring_offers.map(a => a.reference_id);
    assert(offerIds.includes('OFR-9001'), 'Approved offer expiring in 2 days (OFR-9001) must be flagged');
    assert(offerIds.includes('OFR-1004'), 'Already-expired unresponded offer (OFR-1004) must be flagged');
    assert(!offerIds.includes('OFR-9002'), 'Approved offer expiring in 15 days (OFR-9002) must NOT be flagged');
    assert(!offerIds.includes('OFR-1002'), 'Pending Approval offer (OFR-1002) must NOT be flagged as expiring');
    assert(!offerIds.includes('OFR-1003'), 'Accepted offer (OFR-1003) must NOT be flagged');
    console.log('✓ Expiring & expired-unresponded offer alerts verified:', offerIds.join(', '));

    // 6d. Today's interviews list
    assert(dyn.todays_interviews.some(i => i.id === 'INT-9001'), 'Today interview INT-9001 must appear in todays_interviews');
    const intSample = dyn.todays_interviews.find(i => i.id === 'INT-9001');
    assert(intSample.candidate === 'Farhan Chowdhury' && intSample.time === '09:30 - 10:15' && intSample.panelist === 'Alex Morgan' && intSample.status === 'Scheduled', 'Today interview entry schema mismatch');
    assert(dyn.kpis.todays_interviews_count === dyn.todays_interviews.length, 'todays_interviews_count KPI must match todays_interviews length');
    console.log(`✓ Today's interviews verified (${dyn.todays_interviews.length} scheduled for ${dyn.today})`);

    // 7. Filtering by ?department=... and ?alert_type=...
    const engRes = await request('GET', '/api/dashboard/summary?department=Engineering');
    assert(engRes.status === 200 && engRes.body.success, 'Department filter request must return 200');
    const eng = engRes.body.data;
    assert(eng.applicants_per_role.length > 0 && eng.applicants_per_role.every(r => r.department === 'Engineering'), 'All roles under ?department=Engineering must be Engineering');
    assert(eng.todays_interviews.every(i => i.department === 'Engineering'), 'All today interviews under ?department=Engineering must be Engineering');
    assert(eng.alerts.items.length > 0 && eng.alerts.items.every(a => a.department === 'Engineering'), 'All alerts under ?department=Engineering must be Engineering');
    assert(eng.filters.departments.length >= 4, 'filters.departments should still expose all departments for dropdown UI');
    console.log(`✓ Department filter (Engineering) verified: ${eng.applicants_per_role.length} roles, ${eng.alerts.total} alerts`);

    const offerOnlyRes = await request('GET', '/api/dashboard/summary?alert_type=expiring_offers');
    assert(offerOnlyRes.status === 200 && offerOnlyRes.body.data.alerts.items.length >= 2, 'alert_type=expiring_offers must return expiring offer alerts');
    assert(offerOnlyRes.body.data.alerts.items.every(a => a.type === 'expiring_offers'), 'All returned alerts must have type expiring_offers');
    assert(offerOnlyRes.body.data.alerts.grouped.overdue_applications.length === 0, 'Other grouped buckets must be empty when alert_type=expiring_offers');
    assert(offerOnlyRes.body.data.alerts.grouped.pending_scorecards.length === 0, 'Pending scorecards bucket must be empty when alert_type=expiring_offers');

    const comboRes = await request('GET', '/api/dashboard/summary?department=Design&alert_type=pending_scorecards');
    assert(comboRes.status === 200 && comboRes.body.data.alerts.items.length === 1, 'Combined Design + pending_scorecards filter should return INT-1005');
    assert(comboRes.body.data.alerts.items[0].reference_id === 'INT-1005' && comboRes.body.data.alerts.items[0].department === 'Design', 'Combined filter returned unexpected alert');
    console.log('✓ alert_type and combined department+alert_type filtering verified');

    console.log('\n>>> ALL F17 AUTOMATED TESTS PASSED SUCCESSFULLY! <<<');
  } catch (err) {
    console.error('❌ F17 Test failed:', err);
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(JOBS_FILE, backupJobs, 'utf-8');
    fs.writeFileSync(APPS_FILE, backupApps, 'utf-8');
    fs.writeFileSync(OFFERS_FILE, backupOffers, 'utf-8');
    fs.writeFileSync(INTERVIEWS_FILE, backupInterviews, 'utf-8');
    fs.writeFileSync(SCORECARDS_FILE, backupScorecards, 'utf-8');
    server.close(() => {
      process.exit(process.exitCode || 0);
    });
  }
}

runTests();
