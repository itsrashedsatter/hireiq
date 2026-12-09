/**
 * HireIQ — F14 Candidate Profile, Search & History
 * Automated verification suite
 *
 * Run: node test/test_f14.js
 * Snapshots data/ before the server loads and restores it at the end.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
process.env.NODE_ENV = 'test';
const http = require('http');
const snapshot = require('./helpers/dataSnapshot').take();
require('./helpers/openJobs')(); // seed deadlines move with real time
const app = require('../server');

const PORT = 3458;
let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function request(method, path, json) {
  return new Promise((resolve, reject) => {
    const body = json !== undefined ? Buffer.from(JSON.stringify(json)) : null;
    const headers = body ? { 'Content-Type': 'application/json', 'Content-Length': body.length } : {};
    const req = http.request({ hostname: 'localhost', port: PORT, path, method, headers }, res => {
      let data = '';
      res.on('data', c => { data += c; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(data); } catch (e) { /* not JSON */ }
        resolve({ status: res.statusCode, body: parsed });
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

const resumeText = ({ name, email, phone, title = 'Software Engineer', company = 'Acme Ltd', skills = 'JavaScript, React' }) => [
  name,
  `${email} | ${phone}`,
  '',
  'EXPERIENCE',
  `${title} | ${company} | Jan 2022 - Present`,
  '• Built things',
  '',
  'EDUCATION',
  'B.Sc. in Computer Science and Engineering',
  'BRAC University, 2017 - 2021',
  '',
  'SKILLS',
  skills
].join('\n');

async function run() {
  console.log('--- HireIQ F14: Candidate Profile, Search & History — Verification Suite ---');
  const server = app.listen(PORT);

  try {
    /* ---------------- Seeded data ---------------- */
    console.log('\n[1] Seeded profiles & search');
    const all = await request('GET', '/api/candidates');
    check('List candidates', all.status === 200 && all.body.total >= 4, JSON.stringify(all.body && all.body.total));
    check('Default sort is most recent activity', all.body.sort === 'recent');
    const nadia = all.body.data.find(c => c.full_name === 'Nadia Rahman');
    check('Repeat applicant has one profile with 2 resumes', nadia && nadia.resumes_count === 2);
    check('Summary shows application stages', nadia && nadia.applications.some(a => a.stage === 'Rejected') && nadia.applications.some(a => a.stage === 'Screening'));

    const kw = await request('GET', '/api/candidates?search=figma%20chittagong');
    check('Keyword search needs every word', kw.body.data.length >= 1 && kw.body.data.every(c => /Farhan/.test(c.full_name)));
    check('Keyword search sorts by relevance', kw.body.sort === 'relevance');
    const byCompany = await request('GET', '/api/candidates?search=brain%20station');
    check('Search matches company names in experience', byCompany.body.data.some(c => c.id === nadia.id));

    const skills = await request('GET', '/api/candidates?skills=PyTorch,Docker');
    check('Skills filter requires all listed skills', skills.body.data.length === 1 && skills.body.data[0].full_name === 'Imran Kabir');
    const skillsCase = await request('GET', '/api/candidates?skills=pytorch,docker');
    check('Skills filter is case-insensitive', skillsCase.body.total === 1);
    const edu = await request('GET', '/api/candidates?education_level=Masters');
    check('Education filter means "this level or higher"', edu.body.data.every(c => ['Masters', 'Doctorate'].includes(c.highest_education.level)));
    const exp = await request('GET', '/api/candidates?min_experience=7');
    check('Minimum experience filter', exp.body.data.every(c => c.total_experience_years >= 7));
    const expRange = await request('GET', '/api/candidates?min_experience=4&max_experience=7');
    check('Experience range filter', expRange.body.data.every(c => c.total_experience_years >= 4 && c.total_experience_years <= 7));
    const stage = await request('GET', '/api/candidates?stage=Interview');
    check('Stage filter', stage.body.data.length >= 1 && stage.body.data.every(c => c.applications.some(a => a.stage === 'Interview')));
    const job = await request('GET', '/api/candidates?job_posting_id=JOB-1003');
    check('Applied-to-job filter', job.body.data.every(c => c.applications.some(a => a.job_posting_id === 'JOB-1003')));
    const tag = await request('GET', '/api/candidates?tag=nlp');
    check('Tag filter (case-insensitive)', tag.body.total === 1 && tag.body.data[0].tags.includes('NLP'));
    const loc = await request('GET', '/api/candidates?location=chattogram');
    check('Location filter', loc.body.data.length >= 1 && loc.body.data.every(c => /chattogram/i.test(c.location)));
    const byName = await request('GET', '/api/candidates?sort=name');
    const names = byName.body.data.map(c => c.full_name);
    check('Sort by name', names.join() === [...names].sort((a, b) => a.localeCompare(b)).join());
    const byExp = await request('GET', '/api/candidates?sort=experience');
    const years = byExp.body.data.map(c => c.total_experience_years);
    check('Sort by experience', years.every((y, i) => i === 0 || years[i - 1] >= y));
    const paged = await request('GET', '/api/candidates?limit=2&page=2');
    check('Pagination', paged.body.page === 2 && paged.body.data.length <= 2 && paged.body.pages >= 2);
    const badSort = await request('GET', '/api/candidates?sort=random');
    check('Rejects unknown sort (400)', badSort.status === 400);
    const badEdu = await request('GET', '/api/candidates?education_level=Kindergarten');
    check('Rejects unknown education level (400)', badEdu.status === 400);

    /* ---------------- Profile & history ---------------- */
    console.log('\n[2] Profile & history');
    const profile = (await request('GET', `/api/candidates/${nadia.id}`)).body.data;
    check('Profile includes resumes, applications and timeline', profile.resumes.length === 2 && profile.applications.length === 2 && profile.timeline.length > 5);
    check('Latest resume drives the profile', profile.resumes[0].is_latest && profile.headline === 'Software Engineer at Brain Station 23 Ltd', profile.headline);
    check('Applications carry job details', profile.applications.every(a => a.job && a.job.title));
    check('Stage history is kept', profile.applications.find(a => a.stage === 'Rejected').stage_history.length === 3);
    check('Timeline is newest first', profile.timeline.every((e, i) => i === 0 || profile.timeline[i - 1].at >= e.at));
    check('Timeline records resume matched by email', profile.timeline.some(e => e.type === 'resume_added' && /email/.test(e.details || '')));
    const onlyStages = await request('GET', `/api/candidates/${nadia.id}/timeline?type=stage_changed`);
    check('Timeline type filter', onlyStages.body.data.length >= 2 && onlyStages.body.data.every(e => e.type === 'stage_changed'));
    const badType = await request('GET', `/api/candidates/${nadia.id}/timeline?type=party`);
    check('Rejects unknown timeline type (400)', badType.status === 400);
    const missing = await request('GET', '/api/candidates/CAN-9999');
    check('Unknown candidate returns 404', missing.status === 404);

    /* ---------------- Linking new resumes (F4 → F14) ---------------- */
    console.log('\n[3] New resumes create or update profiles');
    const before = (await request('GET', '/api/candidates')).body.total;
    const newRes = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Sadia Islam', email: 'sadia.islam@example.com', phone: '01555-000111', skills: 'Python, Django, PostgreSQL' }),
      job_posting_id: 'JOB-1003'
    });
    const sadiaId = newRes.body.data.candidate_id;
    check('Parsed resume gets a candidate id', /^CAN-\d+$/.test(sadiaId || ''));
    const after = (await request('GET', '/api/candidates')).body.total;
    check('New person creates a new profile', after === before + 1);
    let sadia = (await request('GET', `/api/candidates/${sadiaId}`)).body.data;
    check('Resume linked to a job creates an Applied application', sadia.applications.length === 1 && sadia.applications[0].stage === 'Applied' && sadia.applications[0].job_posting_id === 'JOB-1003');

    // Same phone, different email format → same person
    const second = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Sadia Islam', email: 'SADIA.ISLAM@example.com', phone: '+880 1555 000111', title: 'Senior Software Engineer', company: 'Bkash Limited' })
    });
    check('Same email (any case) matches the existing profile', second.body.data.candidate_id === sadiaId);
    sadia = (await request('GET', `/api/candidates/${sadiaId}`)).body.data;
    check('Profile now has 2 resumes and uses the newest', sadia.resumes.length === 2 && sadia.headline === 'Senior Software Engineer at Bkash Limited', sadia.headline);

    const byPhone = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Sadia I.', email: 'sadia.work@example.com', phone: '01555000111' })
    });
    check('Same phone number matches the existing profile', byPhone.body.data.candidate_id === sadiaId);

    // Re-submitting to the same job does not duplicate the application
    const resubmit = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Sadia Islam', email: 'sadia.islam@example.com', phone: '01555-000111' }),
      job_posting_id: 'JOB-1003'
    });
    sadia = (await request('GET', `/api/candidates/${sadiaId}`)).body.data;
    check('Resubmitting to the same job keeps one application', sadia.applications.length === 1);
    check('Resubmission is recorded in history', sadia.timeline.some(e => e.type === 'application_resubmitted'));

    /* ---------------- Editing ---------------- */
    console.log('\n[4] Editing, tags & locked fields');
    const edited = await request('PUT', `/api/candidates/${sadiaId}`, { headline: 'Backend Engineer (Python)', tags: ['Referral', ' referral ', 'Python  backend'] });
    check('Profile edit saved', edited.status === 200 && edited.body.data.headline === 'Backend Engineer (Python)');
    check('Tags are trimmed and de-duplicated', JSON.stringify(edited.body.data.tags) === JSON.stringify(['Referral', 'Python backend']), JSON.stringify(edited.body.data.tags));
    check('Edited field is locked', edited.body.data.locked_fields.includes('headline'));
    check('Edits and tags are recorded in history', edited.body.data.timeline.some(e => e.type === 'profile_updated') && edited.body.data.timeline.some(e => e.type === 'tags_updated'));

    await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Sadia Islam', email: 'sadia.islam@example.com', phone: '01555-000111', title: 'Staff Engineer', company: 'Pathao Limited' })
    });
    sadia = (await request('GET', `/api/candidates/${sadiaId}`)).body.data;
    check('A new resume does not overwrite a locked field', sadia.headline === 'Backend Engineer (Python)');

    const unlocked = await request('POST', `/api/candidates/${sadiaId}/unlock`, { fields: ['headline'] });
    check('Unlock restores the field from the latest resume', unlocked.body.data.headline === 'Staff Engineer at Pathao Limited', unlocked.body.data && unlocked.body.data.headline);
    const badUnlock = await request('POST', `/api/candidates/${sadiaId}/unlock`, { fields: ['password'] });
    check('Unlock rejects unknown fields (400)', badUnlock.status === 400);

    const badEmail = await request('PUT', `/api/candidates/${sadiaId}`, { email: 'nope' });
    check('Rejects invalid email (400)', badEmail.status === 400);
    const takenEmail = await request('PUT', `/api/candidates/${sadiaId}`, { email: 'nadia.rahman.dev@example.com' });
    check('Rejects an email used by another profile (409)', takenEmail.status === 409);
    const emptyName = await request('PUT', `/api/candidates/${sadiaId}`, { full_name: '   ' });
    check('Rejects an empty name (400)', emptyName.status === 400);
    const tooManyTags = await request('PUT', `/api/candidates/${sadiaId}`, { tags: Array.from({ length: 16 }, (_, i) => `t${i}`) });
    check('Rejects more than 15 tags (400)', tooManyTags.status === 400);

    /* ---------------- Applications ---------------- */
    console.log('\n[5] Applications & stages');
    const addApp = await request('POST', `/api/candidates/${sadiaId}/applications`, { job_posting_id: 'JOB-1001' });
    check('Recruiter adds candidate to another job', addApp.status === 201 && addApp.body.data.stage === 'Applied');
    const dupApp = await request('POST', `/api/candidates/${sadiaId}/applications`, { job_posting_id: 'JOB-1001' });
    check('Duplicate application rejected (409)', dupApp.status === 409);
    const badJob = await request('POST', `/api/candidates/${sadiaId}/applications`, { job_posting_id: 'JOB-0000' });
    check('Unknown job rejected (400)', badJob.status === 400);
    const appId = addApp.body.data.id;
    const moved = await request('PATCH', `/api/applications/${appId}/stage`, { stage: 'Interview', reason: 'Strong technical screen' });
    check('Stage change saved with reason', moved.status === 200 && moved.body.data.stage === 'Interview' && moved.body.data.stage_history.slice(-1)[0].reason === 'Strong technical screen');
    const badStage = await request('PATCH', `/api/applications/${appId}/stage`, { stage: 'Teleported' });
    check('Invalid stage rejected (400)', badStage.status === 400);
    const appDetail = await request('GET', `/api/applications/${appId}`);
    check('Application detail includes resume summary', appDetail.status === 200 && appDetail.body.data.resume && appDetail.body.data.resume.parsed.raw_text === undefined);
    sadia = (await request('GET', `/api/candidates/${sadiaId}`)).body.data;
    check('Stage change appears in history', sadia.timeline.some(e => e.type === 'stage_changed' && /Applied → Interview/.test(e.title)));

    /* ---------------- Resume correction & deletion keep the profile in sync ---------------- */
    console.log('\n[6] Sync with resume changes');
    const latest = sadia.resumes.find(r => r.is_latest);
    await request('PUT', `/api/resumes/${latest.id}`, { contact: { location: 'Sylhet, Bangladesh' } });
    sadia = (await request('GET', `/api/candidates/${sadiaId}`)).body.data;
    check('Correcting the latest resume updates the profile', sadia.location === 'Sylhet, Bangladesh');
    const linkJob = await request('PUT', `/api/resumes/${latest.id}`, { job_posting_id: 'JOB-1002' });
    sadia = (await request('GET', `/api/candidates/${sadiaId}`)).body.data;
    check('Linking a resume to a job afterwards creates the application', linkJob.status === 200 && sadia.applications.some(a => a.job_posting_id === 'JOB-1002'));
    await request('DELETE', `/api/resumes/${latest.id}`);
    sadia = (await request('GET', `/api/candidates/${sadiaId}`)).body.data;
    check('Deleting a resume keeps the profile and history', sadia && sadia.resumes.every(r => r.id !== latest.id) && sadia.timeline.some(e => e.type === 'resume_removed'));
    check('Profile falls back to the next newest resume', sadia.latest_resume_id && sadia.latest_resume_id !== latest.id);

    /* ---------------- Duplicates & merge ---------------- */
    console.log('\n[7] Duplicates & merge');
    const all2 = (await request('GET', '/api/candidates?search=farhan')).body.data;
    const [a, b] = all2;
    const dups = await request('GET', `/api/candidates/${a.id}/duplicates`);
    check('Same-name profile flagged as possible duplicate', dups.body.data.some(d => d.id === b.id && d.reasons.includes('same name')));
    const selfMerge = await request('POST', `/api/candidates/${a.id}/merge`, { source_id: a.id });
    check('Cannot merge a profile into itself (400)', selfMerge.status === 400);
    const target = all2.find(c => c.applications.length) || a;
    const source = all2.find(c => c.id !== target.id);
    const merged = await request('POST', `/api/candidates/${target.id}/merge`, { source_id: source.id });
    check('Merge succeeds', merged.status === 200);
    check('Merged profile holds both resumes', merged.body.data.resumes.length === 2);
    check('Merged profile keeps tags and applications', merged.body.data.tags.length >= 2 && merged.body.data.applications.length >= 1);
    check('Merge recorded in history', merged.body.data.timeline.some(e => e.type === 'profiles_merged'));
    const gone = await request('GET', `/api/candidates/${source.id}`);
    check('Source profile removed after merge', gone.status === 404);
    const resumesOfSource = await request('GET', `/api/resumes?candidate_id=${source.id}`);
    check('Resumes re-pointed to the merged profile', resumesOfSource.body.count === 0);

    /* ---------------- Metrics ---------------- */
    console.log('\n[8] Metrics');
    const metrics = await request('GET', '/api/candidates/metrics');
    const m = metrics.body.data;
    check('Metrics returned', metrics.status === 200 && m.total_candidates >= 4);
    check('Repeat applicants counted', m.repeat_applicants >= 2);
    check('Applications by stage', m.applications_by_stage.Interview >= 2 && m.applications_by_stage.Rejected >= 1);
    check('Tag and skill facets for the filters', m.tags.length > 0 && m.top_skills.length > 0);
    const health = await request('GET', '/api/health');
    check('Health endpoint lists F14', health.body.features.some(f => (f.id || f) === 'F14' || String(f).startsWith('F14')));

    /* ---------------- Corner cases ---------------- */
    console.log('\n[9] Corner cases');
    const tmp = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Temp Person', email: 'temp.person@example.com', phone: '01300-111222' })
    });
    const tmpResumeId = tmp.body.data.id;
    await request('DELETE', `/api/resumes/${tmpResumeId}`);
    const nextRes = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Next Person', email: 'next.person@example.com', phone: '01300-333444' })
    });
    check('A deleted resume\'s id is never given to a new resume', nextRes.body.data.id !== tmpResumeId, `${tmpResumeId} reused`);

    const karim = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Karim Hasan', email: 'karim.hasan@example.com', phone: '01999-888777' })
    });
    const rina = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Rina Hasan', email: 'rina.hasan@example.com', phone: '01999-888777' })
    });
    check('Two people sharing a family phone get separate profiles', karim.body.data.candidate_id !== rina.body.data.candidate_id);
    const karim2 = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Karim Hasan', email: 'karim.work@example.com', phone: '+8801999888777' })
    });
    check('Same phone and same first name still match one profile', karim2.body.data.candidate_id === karim.body.data.candidate_id);
    const karim3 = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Karim Hasan', email: 'karim.hasan@example.com', phone: '01555-121212' })
    });
    check('A later resume with an older email still finds the same profile', karim3.body.data.candidate_id === karim.body.data.candidate_id);

    const clash = await request('PUT', `/api/resumes/${rina.body.data.id}`, { contact: { email: 'karim.hasan@example.com' } });
    check("Correcting a resume to another candidate's email is refused (409)", clash.status === 409);

    const closedUpload = await request('POST', '/api/resumes/parse-text', {
      text: resumeText({ name: 'Late Applicant', email: 'late@example.com', phone: '01700-555666' }),
      job_posting_id: 'JOB-1004'
    });
    check('A resume cannot be linked to a closed job (400)', closedUpload.status === 400);
    const closedAdd = await request('POST', `/api/candidates/${karim.body.data.candidate_id}/applications`, { job_posting_id: 'JOB-1004' });
    check('A candidate cannot be added to a closed job (400)', closedAdd.status === 400);

    const badRange = await request('GET', '/api/candidates?min_experience=10&max_experience=1');
    check('Minimum experience above maximum is refused (400)', badRange.status === 400);
    const lastPage = await request('GET', '/api/candidates?limit=2&page=99');
    check('A page past the end shows the last page', lastPage.body.page === lastPage.body.pages && lastPage.body.data.length > 0);

    await request('PUT', `/api/candidates/${karim.body.data.candidate_id}`, { tags: ['remote'] });
    const karimProfile = (await request('GET', `/api/candidates/${karim.body.data.candidate_id}`)).body.data;
    check('A new tag reuses the spelling already in use ("remote" -> "Remote")', karimProfile.tags.includes('Remote'));
    const tagFacets = (await request('GET', '/api/candidates/metrics')).body.data.tags.filter(t => t.name.toLowerCase() === 'remote');
    check('Tag filters never list the same tag twice', tagFacets.length === 1 && tagFacets[0].count >= 2);
  } catch (err) {
    failed++;
    console.error('\n✗ Suite crashed:', err);
  } finally {
    server.close();
    snapshot.restore();
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

run();
