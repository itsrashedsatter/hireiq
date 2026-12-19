process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const http = require('http');
const app = require('../server');

let server;
const PORT = 3472;

const DATA_DIR = path.join(__dirname, '..', 'data');
const OFFERS_FILE = path.join(DATA_DIR, 'offer_letters.json');
const APPS_FILE = path.join(DATA_DIR, 'applications.json');
const AUDIT_FILE = path.join(DATA_DIR, 'audit_logs.json');
const EMAIL_LOGS_FILE = path.join(DATA_DIR, 'email_logs.json');

function request(method, reqPath, body = null, rawBuffer = false) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: PORT,
      path: reqPath,
      method,
      headers: { 'Content-Type': 'application/json' }
    };

    const req = http.request(options, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (rawBuffer) {
          return resolve({ status: res.statusCode, headers: res.headers, buffer: buf });
        }
        const text = buf.toString('utf-8');
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(text) });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: text });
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
  console.log('--- Starting HireIQ F12 (Offer Letter Generation & Response Tracking) Verification Suite ---');
  const backupOffers = fs.readFileSync(OFFERS_FILE, 'utf-8');
  const backupApps = fs.readFileSync(APPS_FILE, 'utf-8');
  const backupAudit = fs.readFileSync(AUDIT_FILE, 'utf-8');
  const backupEmailLogs = fs.readFileSync(EMAIL_LOGS_FILE, 'utf-8');

  server = app.listen(PORT);

  try {
    // 1. Health check attribution
    const health = await request('GET', '/api/health');
    assert(health.status === 200, 'Health check should return 200');
    const f12 = health.body.features.find(f => f.id === 'F12');
    assert(f12 && f12.author.includes('Saad Bin Shadi Srabon'), 'F12 attribution missing in /api/health');
    console.log('✓ Health check F12 registered to:', f12.author);

    // 2. Metrics, starter offers, and eligible Offer-stage applications
    const metrics = await request('GET', '/api/offers/metrics');
    assert(metrics.status === 200 && metrics.body.data.total >= 4, 'Metrics should report starter offers');
    console.log('✓ Starter offer metrics:', metrics.body.data);

    const eligible = await request('GET', '/api/offers/eligible-applications');
    assert(eligible.status === 200 && eligible.body.data.some(a => a.id === 'APP-2012'), 'APP-2012 should be eligible in Offer stage');
    console.log(`✓ Eligible Offer-stage applications found: ${eligible.body.count}`);

    // 3. Block drafting offer for non-Offer stage application (APP-2001 is Screening)
    const badStage = await request('POST', '/api/offers', {
      application_id: 'APP-2001',
      role: 'Senior Full Stack Engineer',
      salary: '$105,000 / year',
      start_date: '2027-03-01',
      expiry_date: '2027-02-15'
    });
    assert(badStage.status === 400, 'Drafting offer for non-Offer stage application must return 400');
    console.log('✓ Blocked offer draft for non-Offer stage application:', badStage.body.message);

    // 4. Draft an offer for APP-2012 (Offer stage)
    const draft1 = await request('POST', '/api/offers', {
      application_id: 'APP-2012',
      role: 'Talent Acquisition Specialist',
      salary: '$58,000 / year',
      start_date: '2027-03-01',
      expiry_date: '2027-02-20',
      created_by: 'Rashed Satter'
    });
    assert(draft1.status === 201 && draft1.body.data.status === 'Pending Approval', 'Drafted offer must start as Pending Approval');
    assert(draft1.body.data.secure_token === null, 'Pending offer should not have a secure token yet');
    const offer1Id = draft1.body.data.id;
    console.log('✓ Drafted pending offer:', offer1Id);

    // 5. HR Manager rejection requires mandatory reason
    const badReject = await request('PATCH', `/api/offers/${offer1Id}/review`, {
      action: 'reject',
      approved_by: 'Elena Rostova',
      rejection_reason: ''
    });
    assert(badReject.status === 400, 'Rejecting offer without reason must return 400');

    const goodReject = await request('PATCH', `/api/offers/${offer1Id}/review`, {
      action: 'reject',
      approved_by: 'Elena Rostova',
      rejection_reason: 'Revise base salary to match part-time budget band.'
    });
    assert(goodReject.status === 200 && goodReject.body.data.status === 'Rejected', 'Offer should transition to Rejected');
    assert(goodReject.body.audit_log && goodReject.body.audit_log.action === 'OFFER_APPROVAL', 'HR rejection must write OFFER_APPROVAL audit entry');
    console.log('✓ HR Manager rejected offer with mandatory reason and AuditLog:', goodReject.body.audit_log.id);

    // 6. Re-draft offer for APP-2012 and Approve as HR Manager
    const draft2 = await request('POST', '/api/offers', {
      application_id: 'APP-2012',
      role: 'Talent Acquisition Specialist',
      salary: '$54,000 / year',
      start_date: '2027-03-01',
      expiry_date: '2027-02-20',
      created_by: 'Rashed Satter'
    });
    assert(draft2.status === 201, 'Re-drafting after rejection should succeed');
    const offer2Id = draft2.body.data.id;

    const approveRes = await request('PATCH', `/api/offers/${offer2Id}/review`, {
      action: 'approve',
      approved_by: 'Elena Rostova',
      actor_role: 'HR Manager'
    });
    assert(approveRes.status === 200 && approveRes.body.data.status === 'Approved', 'Offer should become Approved');
    const token = approveRes.body.data.secure_token;
    assert(token && token.length >= 32, 'Approving must generate a secure random token');
    assert(approveRes.body.audit_log && approveRes.body.audit_log.action === 'OFFER_APPROVAL', 'Approving must write OFFER_APPROVAL to AuditLog');
    assert(approveRes.body.audit_log.old_value === 'Pending Approval' && approveRes.body.audit_log.new_value.includes('Approved'), 'Audit diff mismatch');
    assert(approveRes.body.email_log && approveRes.body.email_log.template_key === 'offer_letter', 'Approving must queue offer_letter email');
    assert(approveRes.body.email_log.body_html.includes(token), 'Queued offer email must contain the secure candidate token link');

    // Allow emailService setImmediate worker to complete cleanly
    await new Promise(r => setTimeout(r, 120));
    const emailCheck = await request('GET', `/api/email/logs/${approveRes.body.email_log.id}`);
    assert(emailCheck.status === 200 && emailCheck.body.data.status === 'Sent', 'Offer email should dispatch via emailService');
    console.log(`✓ HR approved ${offer2Id}: token generated, AuditLog ${approveRes.body.audit_log.id} recorded, Email ${approveRes.body.email_log.id} dispatched`);

    // 7. PDF Generation (both by offer ID and by candidate secure token)
    const pdfById = await request('GET', `/api/offers/${offer2Id}/pdf`, null, true);
    assert(pdfById.status === 200, 'PDF endpoint by ID should return 200');
    assert((pdfById.headers['content-type'] || '').includes('application/pdf'), 'Content-Type must be application/pdf');
    assert(pdfById.buffer.slice(0, 5).toString('ascii') === '%PDF-', 'Response must be a valid PDF binary starting with %PDF-');
    assert(pdfById.buffer.length > 1000, 'Generated PDF should contain full document content');

    const pdfByToken = await request('GET', `/api/offers/respond/${token}/pdf`, null, true);
    assert(pdfByToken.status === 200 && pdfByToken.buffer.slice(0, 5).toString('ascii') === '%PDF-', 'Candidate token PDF endpoint must stream valid PDF');
    console.log(`✓ PDF offer letter generated cleanly (${pdfById.buffer.length} bytes)`);

    // 8. Secure token lookup (valid vs invalid)
    const badToken = await request('GET', '/api/offers/respond/nonexistent_invalid_token_xyz');
    assert(badToken.status === 404 && badToken.body.code === 'INVALID_TOKEN', 'Invalid token must return 404');

    const validLookup = await request('GET', `/api/offers/respond/${token}`);
    assert(validLookup.status === 200 && validLookup.body.data.can_respond === true, 'Valid token lookup should allow response');
    assert(validLookup.body.data.salary === '$54,000 / year', 'Offer salary mismatch on token lookup');
    console.log('✓ Secure token lookup verified (valid allowed, invalid blocked with 404)');

    // 9. Expired offer rejection (both seeded OFR-1004 and a newly approved past-expiry offer)
    const expiredRespond = await request('POST', '/api/offers/respond/hireiq_demo_ofr1004_expired_3c8e5f1a9042', {
      decision: 'Accepted'
    });
    assert(expiredRespond.status === 400 && expiredRespond.body.code === 'OFFER_EXPIRED', 'Expired offer must reject response with 400 OFFER_EXPIRED');

    const pastDraft = await request('POST', '/api/offers', {
      application_id: 'APP-2011',
      role: 'Product Manager - Talent Platform',
      salary: '$95,000 / year',
      start_date: '2027-01-20',
      expiry_date: '2026-11-01',
      created_by: 'Rashed Satter'
    });
    const pastApproved = await request('PATCH', `/api/offers/${pastDraft.body.data.id}/review`, {
      action: 'approve',
      approved_by: 'Elena Rostova'
    });
    await new Promise(r => setTimeout(r, 100));
    const pastRespond = await request('POST', `/api/offers/respond/${pastApproved.body.data.secure_token}`, {
      decision: 'Accepted'
    });
    assert(pastRespond.status === 400 && pastRespond.body.code === 'OFFER_EXPIRED', 'Past-expiry Approved offer must auto-expire and reject response');
    console.log('✓ Expired offer protection verified (blocks candidate responses past expiry_date)');

    // 10. Candidate Accepts offer -> offer becomes Accepted, linked Application APP-2012 becomes Hired, duplicate response blocked
    const acceptRes = await request('POST', `/api/offers/respond/${token}`, {
      decision: 'Accepted'
    });
    assert(acceptRes.status === 200 && acceptRes.body.data.status === 'Accepted', 'Candidate accept should update offer status to Accepted');
    assert(acceptRes.body.data.application_status === 'Hired', 'Accepting offer must update linked Application status to Hired');

    const appCheckAccepted = await request('GET', '/api/portal/applications/APP-2012');
    assert(appCheckAccepted.status === 200 && appCheckAccepted.body.data.status === 'Hired', 'APP-2012 persisted status must be Hired');

    const duplicateRespond = await request('POST', `/api/offers/respond/${token}`, {
      decision: 'Declined'
    });
    assert(duplicateRespond.status === 409 && duplicateRespond.body.code === 'ALREADY_RESPONDED', 'Second response on already-responded offer must return 409');
    console.log('✓ Candidate Accept updated offer to Accepted, APP-2012 to Hired, and blocked duplicate responses');

    // 11. Candidate Declines offer (seeded OFR-1001 / APP-2007) -> offer becomes Declined, APP-2007 status updated to Rejected
    const declineRes = await request('POST', '/api/offers/respond/hireiq_demo_ofr1001_a9f3c2e8d4b17e6a5029', {
      decision: 'Declined'
    });
    assert(declineRes.status === 200 && declineRes.body.data.status === 'Declined', 'Candidate decline should update offer status to Declined');
    assert(declineRes.body.data.application_status === 'Rejected', 'Declining offer should update linked Application status to Rejected');

    const appCheckDeclined = await request('GET', '/api/portal/applications/APP-2007');
    assert(appCheckDeclined.status === 200 && appCheckDeclined.body.data.status === 'Rejected', 'APP-2007 persisted status must be Rejected');
    console.log('✓ Candidate Decline updated OFR-1001 to Declined and APP-2007 to Rejected');

    console.log('\n>>> ALL F12 AUTOMATED TESTS PASSED SUCCESSFULLY! <<<');
  } catch (err) {
    console.error('❌ F12 Test failed:', err);
    process.exitCode = 1;
  } finally {
    await new Promise(r => setTimeout(r, 120));
    fs.writeFileSync(OFFERS_FILE, backupOffers, 'utf-8');
    fs.writeFileSync(APPS_FILE, backupApps, 'utf-8');
    fs.writeFileSync(AUDIT_FILE, backupAudit, 'utf-8');
    fs.writeFileSync(EMAIL_LOGS_FILE, backupEmailLogs, 'utf-8');
    server.close(() => {
      process.exit(process.exitCode || 0);
    });
  }
}

runTests();
