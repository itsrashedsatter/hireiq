/**
 * HireIQ — F15 Talent Pool & Past-Candidate Re-Matching
 * Automated verification suite
 *
 * Run: node test/test_f15.js
 * Snapshots data/ before the server loads and restores it at the end.
 * Uses the built-in JS scorer from F5 so results do not depend on Python.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
process.env.NODE_ENV = 'test';
process.env.MATCH_ENGINE = 'js';
const http = require('http');
const snapshot = require('./helpers/dataSnapshot').take();
require('./helpers/openJobs')(); // seed deadlines move with real time
const { readCollection, writeCollection } = require('../config/database');
const app = require('../server');

const PORT = 3462;
const SIAM = 'USR-2';
const DEVOPS = 'JOB-1005';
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

function request(method, path, { as, json } = {}) {
  return new Promise((resolve, reject) => {
    const body = json !== undefined ? Buffer.from(JSON.stringify(json)) : null;
    const headers = {};
    if (body) Object.assign(headers, { 'Content-Type': 'application/json', 'Content-Length': body.length });
    if (as) headers['X-User-Id'] = as;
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

const pool = (q = '') => request('GET', `/api/talent-pool${q}`);
const stage = (id, s, reason) => request('PATCH', `/api/applications/${id}/stage`, { as: SIAM, json: { stage: s, reason } });
const entryFor = cid => readCollection('talent_pool').filter(e => e.candidate_id === cid).sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))[0];
const rematch = (job, json = {}) => request('POST', `/api/talent-pool/match/${job}`, { as: SIAM, json });
const byName = async name => (await request('GET', `/api/candidates?search=${encodeURIComponent(name)}`)).body.data[0];

async function run() {
  console.log('--- HireIQ F15: Talent Pool & Past-Candidate Re-Matching — Verification Suite ---');
  const server = app.listen(PORT);

  try {
    const arif = await byName('Arif Mahmud');
    const mitu = await byName('Mitu Das');

    /* ---------------- Pool list ---------------- */
    console.log('\n[1] The pool');
    const health = await request('GET', '/api/health');
    check('Health endpoint lists F15', health.body.features.some(f => (f.id || f) === 'F15'));
    const p0 = await pool();
    check('Lists past candidates (Arif rejected, Mitu withdrew)', p0.status === 200 && p0.body.count === 2 && [arif.id, mitu.id].every(id => p0.body.data.some(e => e.candidate_id === id)));
    check('Each member shows profile and past applications', p0.body.data.every(e => e.candidate && e.candidate.skills.length && e.applications.length));
    check('Metrics count active members', p0.body.metrics.active === 2);
    check('Filter by reason: Rejected', (await pool('?source=Rejected')).body.data.every(e => e.source === 'Rejected'));
    check('Search by skill word finds Arif', (await pool('?search=kubernetes')).body.data.map(e => e.candidate_id).join() === arif.id);
    check('Exact skill filter', (await pool('?skill=figma')).body.data.map(e => e.candidate_id).join() === mitu.id);
    check('Invalid status rejected (400)', (await pool('?status=Sleeping')).status === 400);

    /* ---------------- Opportunities ---------------- */
    console.log('\n[2] Open jobs with strong pool matches');
    const opp = await request('GET', '/api/talent-pool/opportunities?min_score=70');
    const jobStatus = id => readCollection('job_postings').find(j => j.id === id).status;
    check('Only jobs still taking applications', opp.status === 200 && opp.body.data.every(o => jobStatus(o.job.id) !== 'Closed'));
    const devopsOpp = opp.body.data.find(o => o.job.id === DEVOPS);
    check('DevOps job has Arif as a strong match', devopsOpp && devopsOpp.top.some(t => t.candidate_id === arif.id && t.score >= 70));
    check('Invalid minimum score rejected (400)', (await request('GET', '/api/talent-pool/opportunities?min_score=abc')).status === 400);

    /* ---------------- Re-matching ---------------- */
    console.log('\n[3] Re-matching against a job');
    const m1 = await rematch(DEVOPS);
    const sugg = m1.body.data.suggestions;
    check('Scores every active member', m1.status === 200 && m1.body.data.pool_size === 2 && sugg.length === 2);
    check('Best match first (Arif)', sugg[0].candidate_id === arif.id && sugg[0].score > sugg[1].score);
    check('Shows matched and missing skills', sugg[0].matched_skills.some(s => /Kubernetes/.test(s.skill_name)) && Array.isArray(sugg[0].missing_skills));
    check('Shows why they are in the pool and past applications', sugg[0].pool_source === 'Rejected' && sugg[0].past_applications.length === 1);
    check('Suggestions are saved', readCollection('talent_matches').filter(m => m.job_posting_id === DEVOPS && m.status === 'Suggested').length === 2);
    check('Remembers when each member was matched', entryFor(arif.id).last_matched_at);
    const mMin = await rematch(DEVOPS, { min_score: 70 });
    check('Minimum score filters weak matches', mMin.body.data.suggestions.every(s => s.score >= 70) && mMin.body.data.suggestions.length === 1);
    check('Invalid minimum score rejected (400)', (await rematch(DEVOPS, { min_score: 101 })).status === 400);
    check('Unknown job returns 404', (await rematch('JOB-9999')).status === 404);

    /* ---------------- Dismiss ---------------- */
    console.log('\n[4] Dismissing a suggestion');
    const dis = await request('POST', `/api/talent-pool/match/${DEVOPS}/dismiss`, { as: SIAM, json: { candidate_id: mitu.id, reason: 'Design profile, not DevOps' } });
    check('Dismisses Mitu for this job', dis.status === 200 && dis.body.data.status === 'Dismissed');
    check('Dismissed suggestions are hidden on the next run', !(await rematch(DEVOPS)).body.data.suggestions.some(s => s.candidate_id === mitu.id));
    const withDis = (await rematch(DEVOPS, { include_dismissed: true })).body.data.suggestions.find(s => s.candidate_id === mitu.id);
    check('…and shown again on request, with the reason', withDis && withDis.status === 'Dismissed' && withDis.dismissed_reason === 'Design profile, not DevOps');
    check('Dismiss before re-matching that job returns 404', (await request('POST', '/api/talent-pool/match/JOB-1004/dismiss', { json: { candidate_id: mitu.id } })).status === 404);

    /* ---------------- Invite ---------------- */
    console.log('\n[5] Inviting a pool member to apply');
    check('Cannot invite to a closed job (409)', (await request('POST', '/api/talent-pool/match/JOB-1004/invite', { as: SIAM, json: { candidate_id: mitu.id } })).status === 409);
    const inv = await request('POST', `/api/talent-pool/match/${DEVOPS}/invite`, { as: SIAM, json: { candidate_id: arif.id } });
    check('Invite creates an application', inv.status === 201 && inv.body.data.application.job_posting_id === DEVOPS && inv.body.data.application.stage === 'Applied');
    check('Application source is Talent Pool', inv.body.data.application.source === 'Talent Pool');
    check('Suggestion becomes Invited', inv.body.data.match.status === 'Invited');
    check('Member becomes Re-engaged', entryFor(arif.id).status === 'Re-engaged');
    const arifTl = (await request('GET', `/api/candidates/${arif.id}/timeline`)).body.data;
    check('History shows the re-match', arifTl.some(e => e.type === 'talent_pool_invited') && arifTl.some(e => e.type === 'application_created'));
    check('Inviting again is refused (409)', (await request('POST', `/api/talent-pool/match/${DEVOPS}/invite`, { as: SIAM, json: { candidate_id: arif.id } })).status === 409);
    check('Re-engaged members are left out of re-matching', !(await rematch('JOB-1006')).body.data.suggestions.some(s => s.candidate_id === arif.id));
    const profile = (await request('GET', `/api/candidates/${arif.id}`)).body.data;
    check('F14 profile shows the pool status', profile.talent_pool && profile.talent_pool.status === 'Re-engaged');
    check('The new application appears in F6 ranking', (await request('GET', `/api/rankings/${DEVOPS}`)).body.data.ranked.some(r => r.candidate_id === arif.id));
    await stage(inv.body.data.application.id, 'Rejected', 'Hired someone with more Kubernetes depth');
    check('Rejected again: back to Active in the pool', entryFor(arif.id).status === 'Active');

    /* ---------------- Automatic joining ---------------- */
    console.log('\n[6] Joining the pool automatically');
    const nadia = await byName('Nadia Rahman');
    const nadiaOpen = nadia.applications.find(a => !['Rejected', 'Withdrawn', 'Hired'].includes(a.stage));
    check('Nadia has one rejected and one open application', nadia.applications.some(a => a.stage === 'Rejected') && nadiaOpen);
    await stage(nadiaOpen.id, 'Interview');
    check('Not added while another application is open', !entryFor(nadia.id));
    await stage(nadiaOpen.id, 'Withdrawn', 'Took another offer');
    const nEntry = entryFor(nadia.id);
    check('Added when the last open application closes', nEntry && nEntry.status === 'Active' && nEntry.source === 'Withdrawn');
    const nTl = (await request('GET', `/api/candidates/${nadia.id}/timeline?type=talent_pool_added`)).body.data;
    check('History shows "added to the talent pool"', nTl.length === 1 && nTl[0].actor.name === 'M M Tariqul Islam Siam');

    const farhan = (await request('GET', '/api/candidates?search=farhan')).body.data.find(c => c.applications.length);
    await stage(farhan.applications[0].id, 'Hired');
    check('Hired candidates are never added', !entryFor(farhan.id));
    const addHired = await request('POST', '/api/talent-pool', { as: SIAM, json: { candidate_id: farhan.id } });
    check('…not even by hand (409)', addHired.status === 409);

    /* ---------------- Manual add & remove ---------------- */
    console.log('\n[7] Adding and removing by hand');
    check('Needs a candidate id (400)', (await request('POST', '/api/talent-pool', { json: {} })).status === 400);
    check('Unknown candidate returns 404', (await request('POST', '/api/talent-pool', { json: { candidate_id: 'CAN-9999' } })).status === 404);
    check('Note longer than 500 characters rejected (400)', (await request('POST', '/api/talent-pool', { json: { candidate_id: 'CAN-1005', note: 'x'.repeat(501) } })).status === 400);
    const add = await request('POST', '/api/talent-pool', { as: SIAM, json: { candidate_id: 'CAN-1005', note: 'Revisit for lead roles' } });
    check('Adds with a note and who added', add.status === 201 && add.body.data.note === 'Revisit for lead roles' && add.body.data.added_by === 'M M Tariqul Islam Siam');
    check('Someone with an open application is added as Re-engaged', add.body.data.status === 'Re-engaged');
    check('Adding twice is refused (409)', (await request('POST', '/api/talent-pool', { json: { candidate_id: 'CAN-1005' } })).status === 409);

    const imran = await byName('Imran Kabir');
    const imranApp = imran.applications[0];
    await stage(imranApp.id, 'Rejected');
    const imEntry = entryFor(imran.id);
    check('Imran joins after rejection', imEntry && imEntry.status === 'Active');
    const rm = await request('POST', `/api/talent-pool/${imEntry.id}/remove`, { as: SIAM, json: { reason: 'Asked not to be contacted', do_not_contact: true } });
    check('Removes with "do not contact"', rm.status === 200 && rm.body.data.status === 'Removed' && rm.body.data.do_not_contact === true);
    check('Removing twice is refused (409)', (await request('POST', `/api/talent-pool/${imEntry.id}/remove`, { json: {} })).status === 409);
    check('Unknown entry returns 404', (await request('POST', '/api/talent-pool/POOL-9999/remove', { json: {} })).status === 404);
    const again = await request('POST', `/api/candidates/${imran.id}/applications`, { as: SIAM, json: { job_posting_id: 'JOB-1006' } });
    const againId = again.body.data && (again.body.data.id || (again.body.data.application && again.body.data.application.id));
    await stage(againId, 'Rejected');
    check('"Do not contact" stops automatic re-adding', entryFor(imran.id).status === 'Removed');
    check('Removed members are not re-matched', !(await rematch('JOB-1007')).body.data.suggestions.some(s => s.candidate_id === imran.id));
    const removedList = await pool('?status=Removed');
    check('Removed members can still be listed', removedList.body.data.some(e => e.candidate_id === imran.id));

    /* ---------------- Merge & sync ---------------- */
    console.log('\n[8] Profile merge and sync');
    const farhans = (await request('GET', '/api/candidates?search=farhan')).body.data;
    const dup = farhans.find(c => !c.applications.length);
    const keep = farhans.find(c => c.id !== dup.id);
    await request('POST', '/api/talent-pool', { as: SIAM, json: { candidate_id: dup.id } });
    await request('POST', `/api/candidates/${keep.id}/merge`, { as: SIAM, json: { source_id: dup.id } });
    check('Pool entry follows the merged profile', readCollection('talent_pool').every(e => e.candidate_id !== dup.id) && readCollection('talent_pool').some(e => e.candidate_id === keep.id));
    check('Saved scores of the removed profile are dropped', readCollection('match_scores').every(s => s.candidate_id !== dup.id));

    writeCollection('talent_pool', []);
    const sync = await request('POST', '/api/talent-pool/sync', { as: SIAM });
    const synced = readCollection('talent_pool').map(e => e.candidate_id);
    check('Sync finds past candidates again', sync.status === 200 && [arif.id, mitu.id, nadia.id].every(id => synced.includes(id)));
    check('Sync skips hired candidates', !synced.includes(farhan.id));
    check('Sync twice adds nobody', (await request('POST', '/api/talent-pool/sync', { as: SIAM })).body.data.added.length === 0);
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
