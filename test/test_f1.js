process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const http = require('http');
const app = require('../server');

let server;
const PORT = 3458;

const DATA_DIR = path.join(__dirname, '..', 'data');
const REQ_FILE = path.join(DATA_DIR, 'requisitions.json');
const JOB_FILE = path.join(DATA_DIR, 'job_postings.json');
const SKILL_FILE = path.join(DATA_DIR, 'job_skills.json');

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
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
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

async function runTests() {
  console.log('--- Starting HireIQ F1 (Job Requisition & Approval Workflow) Verification Suite ---');
  const backupReq = fs.readFileSync(REQ_FILE, 'utf-8');
  const backupJob = fs.readFileSync(JOB_FILE, 'utf-8');
  const backupSkill = fs.readFileSync(SKILL_FILE, 'utf-8');

  server = app.listen(PORT);

  try {
    // 1. Metrics & initial listing
    const metricsRes = await request('GET', '/api/requisitions/metrics');
    assert(metricsRes.status === 200 && metricsRes.body.success, 'Metrics should return 200');
    console.log('✓ Requisition metrics:', metricsRes.body.data);

    const listRes = await request('GET', '/api/requisitions');
    assert(listRes.status === 200 && listRes.body.count >= 4, 'Should list requisitions');
    console.log('✓ Listed requisitions:', listRes.body.count);

    // 2. Validation on missing required fields
    const badCreate = await request('POST', '/api/requisitions', { title: 'Test' });
    assert(badCreate.status === 400, 'Missing fields should return 400');
    console.log('✓ Validation blocked incomplete requisition submission');

    // 3. Submit a new vacancy requisition (Hiring Manager)
    const createRes = await request('POST', '/api/requisitions', {
      title: 'Platform Security Engineer',
      department: 'Engineering',
      headcount: 2,
      budget_range: '$105,000 - $135,000',
      justification: 'Strengthen API security, RBAC policies, and audit trail integrity.',
      priority: 'High',
      requested_by: 'Alex Morgan (Engineering Manager)'
    });
    assert(createRes.status === 201 && createRes.body.data.status === 'Pending', 'New requisition should start as Pending');
    const reqId = createRes.body.data.id;
    console.log('✓ Created new Pending requisition:', reqId);

    // 4. Enforce rule: Pending requisition CANNOT become a job posting
    const blockedPosting = await request('POST', '/api/job-postings', {
      title: 'Platform Security Engineer',
      department: 'Engineering',
      requisition_id: reqId,
      deadline: '2026-12-30',
      skills: [{ skill_name: 'AppSec', weight: 5 }]
    });
    assert(blockedPosting.status === 400, 'Pending requisition must NOT be allowed to create a job posting');
    console.log('✓ Blocked creating job posting from Pending requisition:', blockedPosting.body.message);

    // 5. HR Manager Requests Changes (requires notes)
    const badChanges = await request('PATCH', `/api/requisitions/${reqId}/review`, {
      action: 'request_changes',
      notes: ''
    });
    assert(badChanges.status === 400, 'Requesting changes without notes must fail');

    const changesRes = await request('PATCH', `/api/requisitions/${reqId}/review`, {
      action: 'request_changes',
      reviewed_by: 'Elena Rostova (HR Manager)',
      notes: 'Please revise headcount from 2 to 1 for Q1 budget.'
    });
    assert(changesRes.status === 200 && changesRes.body.data.status === 'Changes Requested', 'Should transition to Changes Requested');
    console.log('✓ HR Manager requested changes:', changesRes.body.data.status);

    // 6. Hiring Manager edits & resubmits -> returns to Pending
    const resubmitRes = await request('PUT', `/api/requisitions/${reqId}`, {
      headcount: 1,
      resubmit_note: 'Reduced headcount to 1 as requested.'
    });
    assert(resubmitRes.status === 200 && resubmitRes.body.data.status === 'Pending' && resubmitRes.body.data.headcount === 1, 'Resubmit should return status to Pending');
    console.log('✓ Hiring Manager revised & resubmitted -> status:', resubmitRes.body.data.status);

    // 7. HR Manager Approves -> becomes Approved and usable in Job Postings (F2)
    const approveRes = await request('PATCH', `/api/requisitions/${reqId}/review`, {
      action: 'approve',
      reviewed_by: 'Elena Rostova (HR Manager)',
      notes: 'Approved at headcount 1.'
    });
    assert(approveRes.status === 200 && approveRes.body.data.status === 'Approved', 'Should become Approved');
    console.log('✓ HR Manager approved requisition:', reqId);

    const approvedList = await request('GET', '/api/requisitions/approved');
    assert(approvedList.body.data.some(r => r.id === reqId), 'Approved endpoint should include newly approved requisition');

    const allowedPosting = await request('POST', '/api/job-postings', {
      title: 'Platform Security Engineer',
      department: 'Engineering',
      requisition_id: reqId,
      deadline: '2026-12-30',
      skills: [{ skill_name: 'AppSec', weight: 5 }]
    });
    assert(allowedPosting.status === 201, 'Approved requisition should succeed when creating a job posting');
    console.log('✓ Created job posting from Approved requisition:', allowedPosting.body.data.id);

    // 8. Reject workflow (reason mandatory; blocked from posting)
    const req2 = await request('POST', '/api/requisitions', {
      title: 'Temporary Intern',
      department: 'Marketing',
      headcount: 1,
      budget_range: '$15,000 - $20,000',
      justification: 'Short term campaign help.'
    });
    const req2Id = req2.body.data.id;

    const badReject = await request('PATCH', `/api/requisitions/${req2Id}/review`, { action: 'reject', reason: '' });
    assert(badReject.status === 400, 'Reject without reason must fail');

    const goodReject = await request('PATCH', `/api/requisitions/${req2Id}/review`, {
      action: 'reject',
      reason: 'Budget frozen for internships this quarter.'
    });
    assert(goodReject.status === 200 && goodReject.body.data.status === 'Rejected', 'Should be Rejected');
    console.log('✓ Rejected requisition with mandatory reason:', req2Id);

    const blockedRejectedPosting = await request('POST', '/api/job-postings', {
      title: 'Temporary Intern',
      department: 'Marketing',
      requisition_id: req2Id,
      deadline: '2026-12-30'
    });
    assert(blockedRejectedPosting.status === 400, 'Rejected requisition must NOT become a job posting');
    console.log('✓ Blocked creating job posting from Rejected requisition');

    console.log('\n>>> ALL F1 AUTOMATED TESTS PASSED SUCCESSFULLY! <<<');
  } catch (err) {
    console.error('❌ F1 Test failed:', err);
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(REQ_FILE, backupReq, 'utf-8');
    fs.writeFileSync(JOB_FILE, backupJob, 'utf-8');
    fs.writeFileSync(SKILL_FILE, backupSkill, 'utf-8');
    server.close(() => {
      process.exit(process.exitCode || 0);
    });
  }
}

runTests();
