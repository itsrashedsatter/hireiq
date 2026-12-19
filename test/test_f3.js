process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const http = require('http');
const app = require('../server');

let server;
const PORT = 3463;

const DATA_DIR = path.join(__dirname, '..', 'data');
const CANDIDATES_FILE = path.join(DATA_DIR, 'candidates.json');
const APPLICATIONS_FILE = path.join(DATA_DIR, 'applications.json');
const uploadedFilesToCleanup = [];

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
  console.log('--- Starting HireIQ F3 (Candidate Application Portal) Verification Suite ---');
  const backupCandidates = fs.readFileSync(CANDIDATES_FILE, 'utf-8');
  const backupApplications = fs.readFileSync(APPLICATIONS_FILE, 'utf-8');

  server = app.listen(PORT);

  try {
    // 1. Health check attribution
    const health = await request('GET', '/api/health');
    assert(health.status === 200, 'Health check should return 200');
    const f3 = health.body.features.find(f => f.id === 'F3');
    assert(f3 && f3.author.includes('Saad Bin Shadi Srabon'), 'F3 attribution missing in /api/health');
    console.log('✓ Health check F3 registered to:', f3.author);

    // 2. Portal metrics
    const metrics = await request('GET', '/api/portal/metrics');
    assert(metrics.status === 200 && metrics.body.data.open_jobs >= 5, 'Should report open jobs in metrics');
    console.log('✓ Portal metrics:', metrics.body.data);

    // 3. Browse open jobs only (Closed job JOB-1004 must NOT appear)
    const openJobs = await request('GET', '/api/portal/jobs');
    assert(openJobs.status === 200 && openJobs.body.count >= 5, 'Should return published open jobs');
    assert(openJobs.body.data.every(j => j.status === 'Published'), 'All portal jobs must be Published');
    assert(!openJobs.body.data.some(j => j.id === 'JOB-1004'), 'Closed job JOB-1004 must not appear in open jobs');
    console.log(`✓ Listed ${openJobs.body.count} open jobs (Closed jobs properly excluded)`);

    // 4. Filter by department, location, and job_type
    const byDept = await request('GET', '/api/portal/jobs?department=Engineering');
    assert(byDept.status === 200 && byDept.body.count >= 1, 'Department filter should return Engineering jobs');
    assert(byDept.body.data.every(j => j.department === 'Engineering'), 'All results must be Engineering');

    const byLoc = await request('GET', '/api/portal/jobs?location=Remote');
    assert(byLoc.status === 200 && byLoc.body.count >= 1, 'Location filter should return Remote jobs');
    assert(byLoc.body.data.every(j => j.location === 'Remote'), 'All results must be Remote');

    const byType = await request('GET', '/api/portal/jobs?job_type=Internship');
    assert(byType.status === 200 && byType.body.count >= 1, 'Job type filter should return Internship jobs');
    assert(byType.body.data.every(j => j.job_type === 'Internship'), 'All results must be Internship');
    console.log('✓ Open job filters verified (department, location, job_type)');

    // 5. Reject invalid resume extension (.txt)
    const badResume = await request('POST', '/api/portal/applications', {
      job_posting_id: 'JOB-1001',
      full_name: 'Invalid File Tester',
      email: 'bad.resume@example.com',
      phone: '+8801700000111',
      resume_file_name: 'resume.txt',
      cover_letter: 'Attempting to upload a plain text file.'
    });
    assert(badResume.status === 400, 'Non-PDF/DOCX resume must be rejected with 400');
    console.log('✓ Blocked invalid resume format (.txt):', badResume.body.message);

    // 6. Reject applying to a closed job
    const closedApply = await request('POST', '/api/portal/applications', {
      job_posting_id: 'JOB-1004',
      full_name: 'Late Applicant',
      email: 'late.applicant@example.com',
      phone: '+8801700000222',
      resume_file_name: 'late_cv.pdf',
      cover_letter: 'Applying after deadline.'
    });
    assert(closedApply.status === 400, 'Applying to Closed job must return 400');
    console.log('✓ Blocked application to closed job JOB-1004');

    // 7. Submit valid application with PDF base64 upload
    const samplePdfBase64 = Buffer.from('%PDF-1.4\n%HireIQ Sample Resume\n').toString('base64');
    const submitRes = await request('POST', '/api/portal/applications', {
      job_posting_id: 'JOB-1001',
      full_name: 'Arif Hossain',
      email: 'arif.hossain@example.com',
      phone: '+8801799887766',
      gender: 'Male',
      age: 27,
      education: 'B.Sc. in CSE (BRAC University)',
      experience_years: 4,
      skills: ['Node.js', 'React', 'PostgreSQL'],
      resume_file_name: 'Arif_Hossain_CV.pdf',
      resume_mime_type: 'application/pdf',
      resume_base64: samplePdfBase64,
      cover_letter: 'Experienced full stack developer excited to contribute to HireIQ.'
    });
    assert(submitRes.status === 201 && submitRes.body.success, 'Valid PDF application should return 201');
    const appId1 = submitRes.body.data.id;
    assert(submitRes.body.data.status === 'Applied', 'New application status must be Applied');
    const savedDiskPath = path.join(__dirname, '..', submitRes.body.data.resume_path);
    assert(fs.existsSync(savedDiskPath), 'Uploaded PDF resume should be persisted on disk');
    uploadedFilesToCleanup.push(savedDiskPath);
    console.log('✓ Submitted PDF application:', appId1, 'saved at', submitRes.body.data.resume_path);

    // 8. Submit valid DOCX metadata application
    const docxRes = await request('POST', '/api/portal/applications', {
      job_posting_id: 'JOB-1002',
      full_name: 'Maliha Chowdhury',
      email: 'maliha.ux@example.com',
      phone: '+8801899887755',
      resume_file_name: 'Maliha_Portfolio_Resume.docx',
      resume_size: 98400,
      cover_letter: 'UI/UX designer focused on accessible design systems.'
    });
    assert(docxRes.status === 201 && docxRes.body.data.resume_file_name.endsWith('.docx'), 'Valid DOCX application should return 201');
    console.log('✓ Submitted DOCX application:', docxRes.body.data.id);

    // 9. Duplicate application blocking (same job by email AND phone)
    // 9a. Same email + same phone
    const dupBoth = await request('POST', '/api/portal/applications', {
      job_posting_id: 'JOB-1001',
      full_name: 'Arif Hossain',
      email: 'ARIF.HOSSAIN@example.com',
      phone: '+8801799887766',
      resume_file_name: 'Arif_Hossain_CV.pdf',
      cover_letter: 'Duplicate attempt with both email and phone.'
    });
    assert(dupBoth.status === 409 && dupBoth.body.code === 'DUPLICATE_APPLICATION', 'Duplicate email+phone must return 409');
    assert(dupBoth.body.matched_by.includes('email') && dupBoth.body.matched_by.includes('phone'), 'Should detect both email and phone match');

    // 9b. Same email + different phone
    const dupEmail = await request('POST', '/api/portal/applications', {
      job_posting_id: 'JOB-1001',
      full_name: 'Arif H.',
      email: 'arif.hossain@example.com',
      phone: '+8801900112233',
      resume_file_name: 'Arif_v2.pdf',
      cover_letter: 'Duplicate attempt with same email.'
    });
    assert(dupEmail.status === 409 && dupEmail.body.matched_by.includes('email'), 'Duplicate email for same job must return 409');

    // 9c. Different email + same phone (different formatting)
    const dupPhone = await request('POST', '/api/portal/applications', {
      job_posting_id: 'JOB-1001',
      full_name: 'Arif Alternate',
      email: 'arif.alt@example.com',
      phone: '+880 1799-887766',
      resume_file_name: 'Arif_v3.pdf',
      cover_letter: 'Duplicate attempt with same phone.'
    });
    assert(dupPhone.status === 409 && dupPhone.body.matched_by.includes('phone'), 'Duplicate phone for same job must return 409');
    console.log('✓ Duplicate blocking verified for same email+phone, same email, and same formatted phone');

    // 9d. Same candidate applying to a DIFFERENT job must succeed
    const diffJobRes = await request('POST', '/api/portal/applications', {
      job_posting_id: 'JOB-1005',
      full_name: 'Arif Hossain',
      email: 'arif.hossain@example.com',
      phone: '+8801799887766',
      resume_file_name: 'Arif_PM_CV.pdf',
      cover_letter: 'Also interested in Product Management role.'
    });
    assert(diffJobRes.status === 201, 'Same candidate applying to a different job should succeed');
    console.log('✓ Allowed same candidate to apply to a different job:', diffJobRes.body.data.id);

    // 10. Real-time status tracking (by ID, Email, and Phone)
    const trackById = await request('GET', `/api/portal/applications/track?application_id=${encodeURIComponent(appId1)}`);
    assert(trackById.status === 200 && trackById.body.count === 1 && trackById.body.data[0].status === 'Applied', 'Track by ID failed');

    const trackByEmail = await request('GET', '/api/portal/applications/track?email=arif.hossain@example.com');
    assert(trackByEmail.status === 200 && trackByEmail.body.count === 2, 'Track by email should return both applications');

    const trackByPhone = await request('GET', '/api/portal/applications/track?phone=%2B8801799887766');
    assert(trackByPhone.status === 200 && trackByPhone.body.count === 2, 'Track by phone should return both applications');

    const trackSeeded = await request('GET', '/api/portal/applications/APP-2004');
    assert(trackSeeded.status === 200 && trackSeeded.body.data.status === 'Interview', 'Seeded application APP-2004 should report Interview stage');
    console.log('✓ Real-time status tracking verified by ID, email, and phone');

    console.log('\n>>> ALL F3 AUTOMATED TESTS PASSED SUCCESSFULLY! <<<');
  } catch (err) {
    console.error('❌ F3 Test failed:', err);
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(CANDIDATES_FILE, backupCandidates, 'utf-8');
    fs.writeFileSync(APPLICATIONS_FILE, backupApplications, 'utf-8');
    for (const f of uploadedFilesToCleanup) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    server.close(() => {
      process.exit(process.exitCode || 0);
    });
  }
}

runTests();
