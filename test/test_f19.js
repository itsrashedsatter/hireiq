process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const http = require('http');
const app = require('../server');

let server;
const PORT = 3460;

const DATA_DIR = path.join(__dirname, '..', 'data');
const COST_FILE = path.join(DATA_DIR, 'source_costs.json');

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
  console.log('--- Starting HireIQ F19 (Source Effectiveness & Cost-per-Hire) Verification Suite ---');
  const backupCosts = fs.readFileSync(COST_FILE, 'utf-8');
  server = app.listen(PORT);

  try {
    // 1. Fetch full Source ROI report
    const reportRes = await request('GET', '/api/source-roi');
    assert(reportRes.status === 200 && reportRes.body.success, 'Source ROI report should return 200');
    const { summary, sources } = reportRes.body.data;
    assert(sources.length >= 4, 'Should aggregate at least 4 recruitment sources');
    assert(summary.total_applications > 0 && summary.total_hires > 0, 'Summary must have applications and hires');
    assert(summary.overall_cost_per_hire > 0, 'Overall cost-per-hire should be calculated');
    console.log('✓ Source ROI summary:', summary);

    // 2. Verify mathematical accuracy for LinkedIn
    const linkedin = sources.find(s => s.source === 'LinkedIn');
    assert(linkedin && linkedin.hires > 0 && linkedin.total_spend > 0, 'LinkedIn should have hires and spend');
    const expectedCph = Number((linkedin.total_spend / linkedin.hires).toFixed(2));
    assert(linkedin.cost_per_hire === expectedCph, `LinkedIn CPH mismatch: ${linkedin.cost_per_hire} vs ${expectedCph}`);
    console.log(`✓ LinkedIn verified: ${linkedin.applications} apps, ${linkedin.hires} hires, ${linkedin.conversion_rate}% conv, $${linkedin.cost_per_hire} CPH`);

    // 3. Validation on negative spend or missing source
    const badCost = await request('POST', '/api/source-roi/costs', { source: 'LinkedIn', amount: -100 });
    assert(badCost.status === 400, 'Negative spend must return 400');
    console.log('✓ Validation blocked negative spend amount');

    // 4. Add a new spend entry and verify Cost-per-Hire updates immediately
    const createRes = await request('POST', '/api/source-roi/costs', {
      source: 'LinkedIn',
      job_posting_id: 'JOB-1001',
      amount: 550,
      spend_date: '2026-12-01',
      notes: 'Additional LinkedIn campaign boost'
    });
    assert(createRes.status === 201 && createRes.body.data.id, 'Should create spend entry');
    const newId = createRes.body.data.id;

    const updatedReport = await request('GET', '/api/source-roi');
    const updatedLinkedin = updatedReport.body.data.sources.find(s => s.source === 'LinkedIn');
    assert(updatedLinkedin.total_spend === Number((linkedin.total_spend + 550).toFixed(2)), 'Total spend should increase by 550');
    console.log(`✓ Created spend ${newId}; LinkedIn spend updated to $${updatedLinkedin.total_spend}, CPH=$${updatedLinkedin.cost_per_hire}`);

    // 5. Update and delete spend entry
    const editRes = await request('PUT', `/api/source-roi/costs/${newId}`, { amount: 300 });
    assert(editRes.status === 200 && editRes.body.data.amount === 300, 'Should update spend amount');
    const delRes = await request('DELETE', `/api/source-roi/costs/${newId}`);
    assert(delRes.status === 200, 'Should delete spend entry');
    console.log('✓ Updated and deleted spend entry cleanly');

    // 6. Department filter & CSV export
    const engReport = await request('GET', '/api/source-roi?department=Engineering');
    assert(engReport.status === 200 && engReport.body.data.summary.total_applications > 0, 'Engineering filter should return data');

    const csvRes = await request('GET', '/api/source-roi/export/csv');
    assert(csvRes.status === 200 && typeof csvRes.raw === 'string' && csvRes.raw.includes('Cost Per Hire ($)'), 'CSV export should include header');
    console.log('✓ Department filter and CSV export verified');

    console.log('\n>>> ALL F19 AUTOMATED TESTS PASSED SUCCESSFULLY! <<<');
  } catch (err) {
    console.error('❌ F19 Test failed:', err);
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(COST_FILE, backupCosts, 'utf-8');
    server.close(() => {
      process.exit(process.exitCode || 0);
    });
  }
}

runTests();
