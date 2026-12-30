/**
 * HireIQ — F6 Candidate Ranking & Auto-Shortlisting
 * Automated verification suite
 *
 * Run: node test/test_f6.js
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

const PORT = 3461;
const SIAM = 'USR-2';
const JOB = 'JOB-1001';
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

const rank = (q = '') => request('GET', `/api/rankings/${JOB}${q}`);
const appById = id => readCollection('applications').find(a => a.id === id);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function run() {
  console.log('--- HireIQ F6: Candidate Ranking & Auto-Shortlisting — Verification Suite ---');
  const server = app.listen(PORT);

  try {
    /* ---------------- Ranking ---------------- */
    console.log('\n[1] Ranking applicants by F5 match score');
    const health = await request('GET', '/api/health');
    check('Health endpoint lists F6', health.body.features.some(f => (f.id || f) === 'F6'));

    const jobs = await request('GET', '/api/rankings/jobs');
    const j1 = jobs.body.data.find(j => j.id === JOB);
    check('Job list shows applicant counts', jobs.status === 200 && j1 && j1.applicants === 5 && j1.open_applicants === 5);

    const r1 = await rank();
    const ranked = r1.body.data.ranked;
    check('Ranks every open applicant', r1.status === 200 && ranked.length === 5, `got ${ranked && ranked.length}`);
    check('Best score first', ranked.every((r, i) => i === 0 || ranked[i - 1].score >= r.score));
    check('Strongest candidate ranks #1 (Sabrina Akter)', ranked[0].candidate_name === 'Sabrina Akter' && ranked[0].rank === 1);
    check('Weakest candidate ranks last (Rakib Hasan)', ranked[ranked.length - 1].candidate_name === 'Rakib Hasan');
    check('Scores are between 0 and 100', ranked.every(r => r.score >= 0 && r.score <= 100));
    const jobSkillCount = r1.body.data.job.skills.length;
    check('Every required skill is either matched or missing', ranked.every(r => r.matched_skills.length + r.missing_skills.length === jobSkillCount));
    check('Shows the F5 score breakdown', ranked.every(r => ['weighted_skill_score', 'tfidf_similarity', 'experience_score', 'education_score'].every(k => typeof r.breakdown[k] === 'number')));
    check('Uses the F5 formula engine', ranked[0].engine === 'nodejs-tfidf-fallback');
    check('Stats match the list', r1.body.data.stats.ranked === 5 && r1.body.data.stats.top_score === ranked[0].score);
    check('Unknown job returns 404', (await request('GET', '/api/rankings/JOB-9999')).status === 404);

    /* ---------------- Scores are saved ---------------- */
    console.log('\n[2] Saved scores');
    const saved = readCollection('match_scores');
    check('One saved score per applicant', saved.filter(s => s.job_posting_id === JOB).length === 5);
    const firstTime = saved.find(s => s.candidate_id === ranked[0].candidate_id).evaluated_at;
    await sleep(5);
    await rank();
    const again = readCollection('match_scores').find(s => s.candidate_id === ranked[0].candidate_id).evaluated_at;
    check('An unchanged pair is not scored again', again === firstTime);
    await rank('?rescore=true');
    const forced = readCollection('match_scores').find(s => s.candidate_id === ranked[0].candidate_id).evaluated_at;
    check('Re-score recalculates', forced !== firstTime);

    // Correcting a resume (F4) changes the candidate, so their score is refreshed
    const rakib = ranked[ranked.length - 1];
    const rakibCand = (await request('GET', `/api/candidates/${rakib.candidate_id}`)).body.data;
    const resumeId = rakibCand.latest_resume_id;
    const resume = (await request('GET', `/api/resumes/${resumeId}`)).body.data;
    const skills = [...resume.parsed.skills.map(s => s.name), 'Node.js', 'Express.js', 'PostgreSQL', 'REST API', 'React', 'Docker'];
    const fix = await request('PUT', `/api/resumes/${resumeId}`, { as: SIAM, json: { skills } });
    check('Resume correction accepted (F4)', fix.status === 200, JSON.stringify(fix.body && fix.body.message));
    const r2 = await rank();
    const rakibNow = r2.body.data.ranked.find(r => r.candidate_id === rakib.candidate_id);
    check('Score updates after the resume changes', rakibNow.score > rakib.score, `${rakib.score} → ${rakibNow.score}`);

    /* ---------------- Ties, closed apps, blind ---------------- */
    console.log('\n[3] Ties, closed applications and blind review');
    const tieRows = r2.body.data.ranked;
    check('Equal scores share a rank', tieRows.every((r, i) => i === 0 || (r.score === tieRows[i - 1].score ? r.rank === tieRows[i - 1].rank : r.rank === i + 1)));
    const blind = await rank('?blind=true');
    check('Blind view hides names and emails', blind.body.data.ranked.every(r => /^Candidate [A-Z]/.test(r.candidate_name) && r.email === null && r.headline === null));
    check('Blind view keeps the same order', blind.body.data.ranked.map(r => r.application_id).join() === tieRows.map(r => r.application_id).join());

    /* ---------------- Rules ---------------- */
    console.log('\n[4] Shortlist rule');
    const rule0 = await request('GET', `/api/rankings/${JOB}/rule`);
    check('Default rule is threshold 70, no limit', rule0.body.data.threshold === 70 && rule0.body.data.max_shortlist === null && rule0.body.data.is_default);
    for (const [body, label] of [[{ threshold: 150 }, 'threshold 150'], [{ threshold: -1 }, 'threshold -1'], [{ threshold: 'abc' }, 'threshold "abc"'], [{ max_shortlist: 0 }, 'max 0'], [{ max_shortlist: 2.5 }, 'max 2.5']]) {
      const bad = await request('PUT', `/api/rankings/${JOB}/rule`, { as: SIAM, json: body });
      check(`Rejects ${label}`, bad.status === 400);
    }
    const saveRule = await request('PUT', `/api/rankings/${JOB}/rule`, { as: SIAM, json: { threshold: 65, max_shortlist: 10, notify_candidates: false } });
    check('Saves a rule with who saved it', saveRule.status === 200 && saveRule.body.data.threshold === 65 && saveRule.body.data.updated_by === 'M M Tariqul Islam Siam');
    check('Rule for an unknown job returns 404', (await request('PUT', '/api/rankings/JOB-9999/rule', { json: { threshold: 50 } })).status === 404);
    const cleared = await request('PUT', `/api/rankings/${JOB}/rule`, { as: SIAM, json: { threshold: 70, max_shortlist: '' } });
    check('Empty maximum means no limit', cleared.body.data.max_shortlist === null);

    /* ---------------- Preview ---------------- */
    console.log('\n[5] Auto-shortlist preview');
    const current = (await rank()).body.data.ranked;
    const expected = current.filter(r => r.stage === 'Applied' && r.score >= 70 && !r.needs_review).map(r => r.application_id);
    const pv = await request('POST', `/api/rankings/${JOB}/auto-shortlist`, { as: SIAM, json: { preview: true } });
    check('Preview lists Applied candidates at or above the threshold, best first', pv.status === 200 && pv.body.data.shortlisted.map(s => s.application_id).join() === expected.join(), `${pv.body.data.shortlisted.map(s => s.application_id)} vs ${expected}`);
    check('Preview does not change anything', expected.every(id => appById(id).stage === 'Applied'));
    check('Nadia (already in Screening) is not considered', !pv.body.data.shortlisted.some(s => s.candidate_name === 'Nadia Rahman'));
    check('Below-threshold applicants are listed as skipped', pv.body.data.skipped.below_threshold.every(s => s.score < 70));
    const pvMax = await request('POST', `/api/rankings/${JOB}/auto-shortlist`, { as: SIAM, json: { preview: true, max_shortlist: 1 } });
    check('A maximum of 1 keeps only the best', pvMax.body.data.shortlisted.length === 1 && pvMax.body.data.shortlisted[0].application_id === expected[0]);
    check('The rest are reported as over the limit', pvMax.body.data.skipped.over_limit.length === expected.length - 1);
    const pvHigh = await request('POST', `/api/rankings/${JOB}/auto-shortlist`, { as: SIAM, json: { preview: true, threshold: 100 } });
    check('A threshold of 100 shortlists nobody', pvHigh.body.data.shortlisted.length === 0);
    check('Invalid threshold rejected (400)', (await request('POST', `/api/rankings/${JOB}/auto-shortlist`, { json: { threshold: 101 } })).status === 400);

    /* ---------------- Auto-shortlist ---------------- */
    console.log('\n[6] Auto-shortlist');
    const auto = await request('POST', `/api/rankings/${JOB}/auto-shortlist`, { as: SIAM, json: {} });
    check('Shortlists the previewed applicants', auto.status === 200 && auto.body.data.shortlisted.length === expected.length && !auto.body.data.preview);
    const firstApp = appById(expected[0]);
    check('Moves them to Screening', expected.every(id => appById(id).stage === 'Screening'));
    check('Records method, score and who did it', firstApp.shortlist && firstApp.shortlist.method === 'auto' && firstApp.shortlist.by === 'M M Tariqul Islam Siam' && firstApp.shortlist.threshold === 70);
    check('Stage history explains the auto-shortlist', /Auto-shortlisted: match score/.test(firstApp.stage_history[firstApp.stage_history.length - 1].reason));
    const tl = (await request('GET', `/api/candidates/${firstApp.candidate_id}/timeline?type=stage_changed`)).body.data;
    check('Shows in the candidate history (F14)', tl[0] && /Applied → Screening/.test(tl[0].title));
    const r3 = (await rank()).body.data;
    check('Ranking marks them as shortlisted', r3.ranked.filter(r => r.shortlisted).length === expected.length && r3.stats.shortlisted === expected.length);
    const again2 = await request('POST', `/api/rankings/${JOB}/auto-shortlist`, { as: SIAM, json: {} });
    check('Running again shortlists nobody new', again2.body.data.shortlisted.length === 0 && again2.body.data.already_shortlisted === expected.length);
    const capped = await request('POST', `/api/rankings/${JOB}/auto-shortlist`, { as: SIAM, json: { preview: true, threshold: 0, max_shortlist: expected.length } });
    check('Existing shortlisted applicants count towards the maximum', capped.body.data.shortlisted.length === 0);

    /* ---------------- Bulk actions ---------------- */
    console.log('\n[7] Bulk actions');
    const rest = r3.ranked.filter(r => r.stage === 'Applied').map(r => r.application_id);
    check('Bulk needs applicants (400)', (await request('POST', `/api/rankings/${JOB}/bulk`, { json: { action: 'shortlist', application_ids: [] } })).status === 400);
    check('Bulk needs a known action (400)', (await request('POST', `/api/rankings/${JOB}/bulk`, { json: { action: 'delete', application_ids: rest } })).status === 400);
    const logsBefore = readCollection('email_logs').length;
    const bulkS = await request('POST', `/api/rankings/${JOB}/bulk`, { as: SIAM, json: { action: 'shortlist', application_ids: [rest[0], expected[0], 'APP-1003'], notify: true } });
    check('Shortlists the Applied one', bulkS.status === 200 && bulkS.body.data.updated.length === 1 && appById(rest[0]).stage === 'Screening');
    check('Marks it as a manual shortlist', appById(rest[0]).shortlist.method === 'manual');
    check('Skips one already shortlisted and one from another job', bulkS.body.data.skipped.length === 2 && bulkS.body.data.skipped.some(s => /another|this job/.test(s.reason)));
    await sleep(50);
    const mail = readCollection('email_logs').slice(logsBefore);
    check('Sends the F13 "shortlisted" email', bulkS.body.data.notified === 1 && mail.some(l => l.template_key === 'candidate_shortlisted'));
    const last = rest[rest.length - 1];
    const bulkR = await request('POST', `/api/rankings/${JOB}/bulk`, { as: SIAM, json: { action: 'reject', application_ids: [last], reason: 'Below the bar for a senior role' } });
    check('Rejects with the given reason', bulkR.body.data.updated.length === 1 && appById(last).stage === 'Rejected' && appById(last).stage_history.slice(-1)[0].reason === 'Below the bar for a senior role');
    const bulkR2 = await request('POST', `/api/rankings/${JOB}/bulk`, { as: SIAM, json: { action: 'reject', application_ids: [last] } });
    check('Rejecting twice is skipped', bulkR2.body.data.updated.length === 0 && /Already Rejected/.test(bulkR2.body.data.skipped[0].reason));
    const r4 = (await rank()).body.data;
    check('Rejected applicants leave the ranking', !r4.ranked.some(r => r.application_id === last));
    const withClosed = (await rank('?include_closed=true')).body.data;
    check('…but can be shown again', withClosed.ranked.some(r => r.application_id === last && !r.is_open));

    /* ---------------- Jobs without skills ---------------- */
    console.log('\n[8] Jobs without required skills');
    writeCollection('job_skills', readCollection('job_skills').filter(s => s.job_posting_id !== 'JOB-1003'));
    const noSkills = await request('GET', '/api/rankings/JOB-1003');
    check('Ranking warns that scores are unreliable', noSkills.body.data.warnings.some(w => /no required skills/.test(w)));
    const blocked = await request('POST', '/api/rankings/JOB-1003/auto-shortlist', { as: SIAM, json: {} });
    check('Auto-shortlist is refused (400)', blocked.status === 400 && /required skills/.test(blocked.body.message));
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
