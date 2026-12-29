process.env.NODE_ENV = 'test';
const http = require('http');
const app = require('../server');

let server;
const PORT = 3461;

function request(method, reqPath) {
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
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function runTests() {
  console.log('--- Starting HireIQ F18 (Recruitment Analytics & Reports) Verification Suite ---');
  server = app.listen(PORT);

  try {
    // 1. Full analytics report
    const res = await request('GET', '/api/analytics/reports');
    assert(res.status === 200 && res.body.success, 'Analytics report should return 200');
    const { summary, funnel, time_to_hire_by_role, department_progress } = res.body.data;

    assert(summary.total_applications >= 10, 'Should have seeded applications');
    assert(summary.total_hires >= 4, 'Should have seeded hires');
    assert(summary.avg_time_to_hire > 0, 'Avg time-to-hire should be > 0 days');
    console.log('✓ Analytics summary:', summary);

    // 2. Funnel stage monotonicity (Applied >= Screening >= Interview >= Offer >= Hired)
    assert(funnel.length === 5, 'Funnel must contain all 5 stages');
    for (let i = 1; i < funnel.length; i++) {
      assert(funnel[i].count <= funnel[i - 1].count, `Funnel count at ${funnel[i].stage} cannot exceed ${funnel[i - 1].stage}`);
    }
    console.log('✓ Funnel & stage pass rates verified:', funnel.map(f => `${f.stage}:${f.count}(${f.step_pass_rate}%)`).join(' -> '));

    // 3. Time-to-hire by role
    assert(time_to_hire_by_role.some(r => r.hires > 0 && r.avg_days > 0), 'At least one role should compute avg time-to-hire');
    console.log('✓ Time-to-hire roles computed:', time_to_hire_by_role.length);

    // 4. Department progress
    assert(department_progress.some(d => d.department === 'Engineering' && d.hires > 0), 'Department progress should include Engineering');
    console.log('✓ Department progress computed:', department_progress.length, 'departments');

    // 5. Department & Date filters
    const filtered = await request('GET', '/api/analytics/reports?department=Design&start_date=2026-11-01&end_date=2026-11-30');
    assert(filtered.status === 200 && filtered.body.data.department_progress.every(d => d.department === 'Design'), 'Department filter should restrict to Design');
    console.log('✓ Date & Department filter verified (Design apps:', filtered.body.data.summary.total_applications, ')');

    // 6. CSV export
    const csvRes = await request('GET', '/api/analytics/reports/export/csv');
    assert(csvRes.status === 200 && typeof csvRes.raw === 'string', 'CSV export should return 200 text');
    assert(csvRes.raw.includes('SECTION: STAGE FUNNEL & PASS RATES'), 'CSV should include stage funnel section');
    assert(csvRes.raw.includes('SECTION: TIME-TO-HIRE BY ROLE'), 'CSV should include time-to-hire section');
    assert(csvRes.raw.includes('SECTION: DEPARTMENT PROGRESS'), 'CSV should include department progress section');
    console.log('✓ Multi-section analytics CSV export verified');

    console.log('\n>>> ALL F18 AUTOMATED TESTS PASSED SUCCESSFULLY! <<<');
  } catch (err) {
    console.error('❌ F18 Test failed:', err);
    process.exitCode = 1;
  } finally {
    server.close(() => {
      process.exit(process.exitCode || 0);
    });
  }
}

runTests();
