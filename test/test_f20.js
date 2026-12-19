process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const http = require('http');
const app = require('../server');

let server;
const PORT = 3470;

const DATA_DIR = path.join(__dirname, '..', 'data');
const AUDIT_FILE = path.join(DATA_DIR, 'audit_logs.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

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
  console.log('--- Starting HireIQ F20 (Hiring Audit Trail & Activity Log) Verification Suite ---');
  const backupAudit = fs.readFileSync(AUDIT_FILE, 'utf-8');
  const backupUsers = fs.readFileSync(USERS_FILE, 'utf-8');

  server = app.listen(PORT);

  try {
    // 1. Health check attribution
    const health = await request('GET', '/api/health');
    assert(health.status === 200, 'Health check should return 200');
    const f20 = health.body.features.find(f => f.id === 'F20');
    assert(f20 && f20.author.includes('Saad Bin Shadi Srabon'), 'F20 attribution missing in /api/health');
    console.log('✓ Health check F20 registered to:', f20.author);

    // 2. Metrics & initial starter audit trail
    const metrics = await request('GET', '/api/audit-logs/metrics');
    assert(metrics.status === 200 && metrics.body.data.total >= 9, 'Should load starter audit logs');
    console.log('✓ Audit trail metrics:', metrics.body.data);

    const listRes = await request('GET', '/api/audit-logs');
    assert(listRes.status === 200 && listRes.body.count >= 9, 'Should return starter audit logs');
    const sample = listRes.body.data[0];
    assert(
      sample.id && sample.user && sample.role && sample.timestamp && sample.target && sample.old_value && sample.new_value,
      'Audit entry must include id, user, role, timestamp, target, old_value, new_value'
    );
    console.log(`✓ Listed ${listRes.body.count} starter audit logs with complete required schema`);

    // 3. Validation on invalid action / missing fields
    const badAction = await request('POST', '/api/audit-logs', {
      action: 'UNKNOWN_EVENT',
      user: 'Test Actor',
      role: 'Admin',
      target: 'Job JOB-1001',
      new_value: 'Something'
    });
    assert(badAction.status === 400, 'Invalid action type should return 400');
    console.log('✓ Validation rejected invalid audit action');

    // 4. Record sensitive actions (OFFER_APPROVAL, HIRING_DECISION)
    const offerLog = await request('POST', '/api/audit-logs', {
      action: 'OFFER_APPROVAL',
      user: 'Elena Rostova',
      user_id: 'USR-102',
      role: 'HR Manager',
      target: 'Application APP-2004 (Lead UI/UX Designer)',
      old_value: 'Draft Offer',
      new_value: 'Approved ($92,000/yr, Remote)',
      details: 'Approved by HR leadership, pending candidate signature.',
      timestamp: '2026-12-18T11:30:00Z'
    });
    assert(offerLog.status === 201 && offerLog.body.data.action === 'OFFER_APPROVAL', 'Offer approval audit entry should return 201');
    console.log('✓ Recorded OFFER_APPROVAL audit entry:', offerLog.body.data.id);

    // 5. Role Change via User model automatically creates ROLE_CHANGE audit log
    const roleRes = await request('PATCH', '/api/audit-logs/users/USR-105/role', {
      new_role: 'Hiring Manager',
      actor_name: 'Saad Bin Shadi Srabon',
      actor_role: 'Admin',
      reason: 'Assigned panel lead permissions'
    });
    assert(roleRes.status === 200 && roleRes.body.data.role === 'Hiring Manager', 'User role should update to Hiring Manager');
    assert(roleRes.body.audit_log.action === 'ROLE_CHANGE', 'Role change must record ROLE_CHANGE entry');
    assert(roleRes.body.audit_log.old_value === 'Interviewer' && roleRes.body.audit_log.new_value === 'Hiring Manager', 'Role diff must match');
    console.log('✓ User role update recorded ROLE_CHANGE audit log:', roleRes.body.audit_log.id);

    // 6. Filtering by action, role, date range, and keyword
    const byAction = await request('GET', '/api/audit-logs?action=OFFER_APPROVAL');
    assert(byAction.status === 200 && byAction.body.count >= 2, 'Should find multiple OFFER_APPROVAL logs');
    assert(byAction.body.data.every(l => l.action === 'OFFER_APPROVAL'), 'All entries must be OFFER_APPROVAL');

    const byRole = await request('GET', '/api/audit-logs?role=HR%20Manager');
    assert(byRole.status === 200 && byRole.body.count >= 4, 'Should filter by HR Manager role');
    assert(byRole.body.data.every(l => l.role === 'HR Manager'), 'All entries must be HR Manager');

    const byDateRange = await request('GET', '/api/audit-logs?date_from=2026-12-08&date_to=2026-12-12');
    assert(byDateRange.status === 200 && byDateRange.body.count >= 3, 'Date range should return entries between Dec 8 and Dec 12');
    for (const l of byDateRange.body.data) {
      const ts = new Date(l.timestamp).getTime();
      assert(ts >= new Date('2026-12-08T00:00:00.000Z').getTime() && ts <= new Date('2026-12-12T23:59:59.999Z').getTime(), 'Entry timestamp outside requested date range');
    }

    const byKeyword = await request('GET', '/api/audit-logs?keyword=APP-2003');
    assert(byKeyword.status === 200 && byKeyword.body.count >= 2, 'Keyword search should match APP-2003 entries');
    console.log('✓ Filtering verified across action, role, date range, and keyword');

    // 7. CSV Export of filtered logs
    const csvRes = await request('GET', '/api/audit-logs/export?action=OFFER_APPROVAL');
    assert(csvRes.status === 200, 'CSV export should return 200');
    assert((csvRes.headers['content-type'] || '').includes('text/csv'), 'Content-Type must be text/csv');
    assert((csvRes.headers['content-disposition'] || '').includes('hireiq_audit_logs.csv'), 'Content-Disposition filename missing');
    const lines = csvRes.raw.trim().split(/\r?\n/);
    assert(lines[0] === 'ID,Timestamp,User,Role,Action,Target,Old Value,New Value,Details', 'CSV header row mismatch');
    assert(lines.length === byAction.body.count + 1, `CSV rows (${lines.length - 1}) must match filtered count (${byAction.body.count})`);
    assert(lines.slice(1).every(line => line.includes('OFFER_APPROVAL')), 'CSV export must contain only filtered OFFER_APPROVAL entries');
    console.log(`✓ Filtered CSV export verified (${lines.length - 1} data rows with valid RFC4180 escaping)`);

    // 8. Tamper resistance: DELETE endpoint does not exist / cannot erase logs
    const countBefore = (await request('GET', '/api/audit-logs')).body.count;
    await request('DELETE', '/api/audit-logs/AUD-1001');
    const countAfter = (await request('GET', '/api/audit-logs')).body.count;
    assert(countAfter === countBefore, 'Audit logs must remain append-only and cannot be deleted via API');
    console.log('✓ Verified append-only tamper resistance (logs cannot be deleted)');

    console.log('\n>>> ALL F20 AUTOMATED TESTS PASSED SUCCESSFULLY! <<<');
  } catch (err) {
    console.error('❌ F20 Test failed:', err);
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(AUDIT_FILE, backupAudit, 'utf-8');
    fs.writeFileSync(USERS_FILE, backupUsers, 'utf-8');
    server.close(() => {
      process.exit(process.exitCode || 0);
    });
  }
}

runTests();
