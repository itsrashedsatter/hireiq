process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const http = require('http');
const app = require('../server');

let server;
const PORT = 3467;

const DATA_DIR = path.join(__dirname, '..', 'data');
const JOBS_FILE = path.join(DATA_DIR, 'job_postings.json');
const APPS_FILE = path.join(DATA_DIR, 'applications.json');
const AUDIT_FILE = path.join(DATA_DIR, 'audit_logs.json');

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

async function runTests() {
  console.log('--- Starting HireIQ F7 (Blind Screening Mode) Verification Suite ---');
  const backupJobs = fs.readFileSync(JOBS_FILE, 'utf-8');
  const backupApps = fs.readFileSync(APPS_FILE, 'utf-8');
  const backupAudit = fs.readFileSync(AUDIT_FILE, 'utf-8');

  server = app.listen(PORT);

  try {
    // 1. Health check attribution
    const health = await request('GET', '/api/health');
    assert(health.status === 200, 'Health check should return 200');
    const f7 = health.body.features.find(f => f.id === 'F7');
    assert(f7 && f7.author.includes('Saad Bin Shadi Srabon'), 'F7 attribution missing in /api/health');
    console.log('✓ Health check F7 registered to:', f7.author);

    // 2. Metrics & Per-Job Blind Status
    const metrics = await request('GET', '/api/blind-screening/metrics');
    assert(metrics.status === 200 && metrics.body.data.blind_enabled_jobs >= 3, 'Metrics should report blind-enabled jobs');
    assert(metrics.body.data.masked_applications >= 3, 'Metrics should report masked starter applications');
    console.log('✓ Blind screening metrics:', metrics.body.data);

    // 3. Verify strict PII masking when Blind Screening is ON (APP-2001 under JOB-1001)
    const maskedRes = await request('GET', '/api/blind-screening/applications/APP-2001');
    assert(maskedRes.status === 200 && maskedRes.body.data.is_masked === true, 'APP-2001 must be masked');
    assert(maskedRes.body.data.display_name === 'Anonymous Candidate #APP-2001', 'Candidate name must be anonymized');
    assert(maskedRes.body.data.photo_url === null, 'Candidate photo must be hidden (null)');
    assert(maskedRes.body.data.gender === 'Hidden', 'Candidate gender must be hidden');
    assert(maskedRes.body.data.age === 'Hidden', 'Candidate age must be hidden');
    assert(maskedRes.body.data.email === 'Hidden', 'Candidate email must be hidden');
    assert(maskedRes.body.data.phone === 'Hidden', 'Candidate phone must be hidden');

    const serializedMasked = JSON.stringify(maskedRes.body.data);
    assert(!serializedMasked.includes('Nadia Rahman'), 'Real name must NOT leak anywhere in masked payload');
    assert(!serializedMasked.includes('nadia.rahman.dev@example.com'), 'Real email must NOT leak anywhere in masked payload');
    assert(!serializedMasked.includes('+8801711223344'), 'Real phone must NOT leak anywhere in masked payload');
    assert(maskedRes.body.data.skills.length > 0 && maskedRes.body.data.education.length > 0, 'Merit data (skills/education) must remain visible');
    console.log('✓ Verified strict PII masking on APP-2001 (name, photo, gender, age, email, phone hidden; merit fields visible)');

    // 4. Verify unmasked view when Blind Screening is OFF (APP-2005 under JOB-1002)
    const visibleRes = await request('GET', '/api/blind-screening/applications/APP-2005');
    assert(visibleRes.status === 200 && visibleRes.body.data.is_masked === false, 'APP-2005 should be visible while JOB-1002 blind mode is OFF');
    assert(visibleRes.body.data.display_name === 'Rifat Hasan', 'Real name should show when blind mode is OFF');
    assert(visibleRes.body.data.photo_url !== null && visibleRes.body.data.email === 'rifat.design@example.com', 'Contact & photo visible when blind OFF');
    console.log('✓ Verified unmasked visibility for JOB-1002 (Blind OFF)');

    // 5. Toggle JOB-1002 Blind Screening ON -> masks APP-2005 & writes BLIND_MODE_TOGGLE to AuditLog
    const toggleRes = await request('PATCH', '/api/blind-screening/jobs/JOB-1002/toggle', {
      blind_screening: true,
      actor_name: 'Saad Bin Shadi Srabon',
      actor_role: 'Admin',
      reason: 'Enabling blind screening for Design evaluation round'
    });
    assert(toggleRes.status === 200 && toggleRes.body.data.blind_screening === true, 'JOB-1002 blind_screening should now be true');
    assert(toggleRes.body.audit_log && toggleRes.body.audit_log.action === 'BLIND_MODE_TOGGLE', 'Toggle must write BLIND_MODE_TOGGLE audit log');
    assert(toggleRes.body.audit_log.old_value === 'Disabled' && toggleRes.body.audit_log.new_value === 'Enabled', 'Toggle audit diff mismatch');

    const nowMaskedRes = await request('GET', '/api/blind-screening/applications/APP-2005');
    assert(nowMaskedRes.body.data.is_masked === true && !JSON.stringify(nowMaskedRes.body.data).includes('Rifat Hasan'), 'APP-2005 must immediately mask after toggle ON');
    console.log('✓ Per-job toggle masked APP-2005 and logged BLIND_MODE_TOGGLE:', toggleRes.body.audit_log.id);

    // 6. Manual Reveal on APP-2002 -> reveals identity & writes IDENTITY_REVEAL to AuditLog
    const beforeReveal = await request('GET', '/api/blind-screening/applications/APP-2002');
    assert(beforeReveal.body.data.is_masked === true, 'APP-2002 should start masked');

    const revealRes = await request('POST', '/api/blind-screening/applications/APP-2002/reveal', {
      actor_name: 'Elena Rostova',
      actor_role: 'HR Manager',
      reason: 'Early conflict-of-interest verification requested by HR'
    });
    assert(revealRes.status === 200 && revealRes.body.data.identity_revealed === true && revealRes.body.data.is_masked === false, 'Manual reveal must unmask candidate');
    assert(revealRes.body.data.display_name === 'Tanvir Ahmed' && revealRes.body.data.phone === '+8801812334455', 'Revealed candidate details must be returned');
    assert(revealRes.body.audit_log && revealRes.body.audit_log.action === 'IDENTITY_REVEAL', 'Manual reveal must write IDENTITY_REVEAL to AuditLog');

    const revealAuditCheck = await request('GET', `/api/audit-logs/${revealRes.body.audit_log.id}`);
    assert(revealAuditCheck.status === 200 && revealAuditCheck.body.data.target.includes('APP-2002'), 'Manual reveal audit log must persist in AuditLog');
    console.log('✓ Manual reveal unmasked APP-2002 and wrote AuditLog:', revealRes.body.audit_log.id);

    // 7. Shortlisting APP-2001 -> auto-reveals identity & writes BOTH STAGE_CHANGE and IDENTITY_REVEAL to AuditLog
    const shortlistRes = await request('POST', '/api/blind-screening/applications/APP-2001/shortlist', {
      actor_name: 'Elena Rostova',
      actor_role: 'HR Manager',
      note: 'Top full-stack microservices competencies'
    });
    assert(shortlistRes.status === 200 && shortlistRes.body.data.status === 'Shortlisted', 'Shortlist should update stage to Shortlisted');
    assert(shortlistRes.body.data.identity_revealed === true && shortlistRes.body.data.is_masked === false, 'Shortlisting must auto-reveal candidate identity');
    assert(shortlistRes.body.data.display_name === 'Nadia Rahman' && shortlistRes.body.data.email === 'nadia.rahman.dev@example.com', 'Shortlisted candidate PII should now be visible');

    const auditActions = (shortlistRes.body.audit_logs || []).map(l => l.action);
    assert(auditActions.includes('STAGE_CHANGE') && auditActions.includes('IDENTITY_REVEAL'), 'Shortlisting a blind candidate must write STAGE_CHANGE and IDENTITY_REVEAL to AuditLog');
    console.log('✓ Shortlisting APP-2001 auto-revealed identity and wrote AuditLog entries:', shortlistRes.body.audit_logs.map(l => `${l.id}:${l.action}`).join(', '));

    // 8. Rejecting APP-2006 (JOB-1003, blind ON) keeps identity masked & writes HIRING_DECISION to AuditLog
    const rejectRes = await request('PATCH', '/api/blind-screening/applications/APP-2006/status', {
      status: 'Rejected',
      actor_name: 'Rashed Satter',
      actor_role: 'Recruiter',
      note: 'Role budget shifted'
    });
    assert(rejectRes.status === 200 && rejectRes.body.data.status === 'Rejected', 'Status should become Rejected');
    assert(rejectRes.body.data.is_masked === true && !JSON.stringify(rejectRes.body.data).includes('Ayesha'), 'Blind rejection must keep candidate identity hidden');
    assert(rejectRes.body.audit_logs.some(l => l.action === 'HIRING_DECISION'), 'Rejection must write HIRING_DECISION to AuditLog');
    console.log('✓ Blind rejection preserved anonymity on APP-2006 and logged HIRING_DECISION');

    console.log('\n>>> ALL F7 AUTOMATED TESTS PASSED SUCCESSFULLY! <<<');
  } catch (err) {
    console.error('❌ F7 Test failed:', err);
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(JOBS_FILE, backupJobs, 'utf-8');
    fs.writeFileSync(APPS_FILE, backupApps, 'utf-8');
    fs.writeFileSync(AUDIT_FILE, backupAudit, 'utf-8');
    server.close(() => {
      process.exit(process.exitCode || 0);
    });
  }
}

runTests();
