process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const http = require('http');
const app = require('../server');

let server;
const PORT = 3459;

const DATA_DIR = path.join(__dirname, '..', 'data');
const MATCH_FILE = path.join(DATA_DIR, 'job_match_results.json');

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
  console.log('--- Starting HireIQ F5 (AI Job-Match Scoring & Skill Gap Analysis) Verification Suite ---');
  const backupMatches = fs.readFileSync(MATCH_FILE, 'utf-8');
  server = app.listen(PORT);

  try {
    // 1. Metrics & candidates
    const metricsRes = await request('GET', '/api/job-matches/metrics');
    assert(metricsRes.status === 200 && metricsRes.body.success, 'Metrics should return 200');
    console.log('✓ Match metrics:', metricsRes.body.data);

    const candRes = await request('GET', '/api/job-matches/candidates?job_posting_id=JOB-1001');
    assert(candRes.status === 200 && candRes.body.count >= 3, 'Should return parsed resumes for JOB-1001');
    console.log('✓ Parsed resumes for JOB-1001:', candRes.body.count);

    // 2. Evaluate parsed application APP-2003 (weak match for JOB-1001)
    const weakEval = await request('POST', '/api/job-matches/evaluate', {
      application_id: 'APP-2003',
      job_posting_id: 'JOB-1001'
    });
    assert(weakEval.status === 201 && weakEval.body.data.score >= 0 && weakEval.body.data.score <= 100, 'Score must be 0-100');
    assert(weakEval.body.data.missing_skills.length > 0, 'Weak candidate should have missing skills');
    assert(weakEval.body.data.engine === 'python-sklearn-tfidf', `Expected python-sklearn-tfidf engine, got ${weakEval.body.data.engine}`);
    console.log(`✓ Weak candidate APP-2003 scored ${weakEval.body.data.score}/100 (missing: ${weakEval.body.data.missing_skills.length}, engine: ${weakEval.body.data.engine})`);

    // 3. Evaluate custom strong resume vs JOB-1003 (ML Engineer)
    const strongEval = await request('POST', '/api/job-matches/evaluate', {
      job_posting_id: 'JOB-1003',
      custom_resume: {
        candidate_name: 'Test ML Expert',
        experience_years: 5,
        education: 'M.Sc. in Computer Science',
        skills: ['Python', 'PyTorch', 'spaCy', 'NLP', 'Scikit-Learn', 'TF-IDF', 'FastAPI'],
        resume_text: 'Machine Learning Engineer experienced in Python, PyTorch, spaCy NLP information extraction, Scikit-Learn TF-IDF vectorization, cosine similarity, and FastAPI microservices.'
      }
    });
    assert(strongEval.status === 201 && strongEval.body.data.score >= 80, 'Strong ML candidate should score >= 80');
    assert(strongEval.body.data.matched_skills.length === 4 && strongEval.body.data.missing_skills.length === 0, 'Strong ML candidate should match all 4 skills');
    console.log(`✓ Strong ML candidate scored ${strongEval.body.data.score}/100 (matched: ${strongEval.body.data.matched_skills.length}, tfidf: ${strongEval.body.data.tfidf_similarity}%)`);

    // 4. Filter by min_score
    const filtered = await request('GET', '/api/job-matches?min_score=75');
    assert(filtered.status === 200 && filtered.body.data.every(r => r.score >= 75), 'All filtered results must be >= 75');
    console.log(`✓ Filtered strong matches (>=75): ${filtered.body.count}`);

    // 5. Batch evaluate all applicants for JOB-1002
    const batchRes = await request('POST', '/api/job-matches/evaluate-job/JOB-1002');
    assert(batchRes.status === 200 && batchRes.body.count >= 2, 'Batch should evaluate all applicants for JOB-1002');
    console.log(`✓ Batch evaluated ${batchRes.body.count} applicants for JOB-1002`);

    // 6. Validation on empty custom resume
    const badRes = await request('POST', '/api/job-matches/evaluate', { job_posting_id: 'JOB-1001', custom_resume: { candidate_name: 'Empty' } });
    assert(badRes.status === 400, 'Empty custom resume should return 400');
    console.log('✓ Validation blocked empty custom resume');

    console.log('\n>>> ALL F5 AUTOMATED TESTS PASSED SUCCESSFULLY! <<<');
  } catch (err) {
    console.error('❌ F5 Test failed:', err);
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(MATCH_FILE, backupMatches, 'utf-8');
    server.close(() => {
      process.exit(process.exitCode || 0);
    });
  }
}

runTests();
