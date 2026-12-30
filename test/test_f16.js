/**
 * HireIQ — F16 Hiring Team Collaboration & Internal Notes
 * Automated verification suite
 *
 * Run: node test/test_f16.js
 * Snapshots data/ before the server loads and restores it at the end.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
process.env.NODE_ENV = 'test';
const http = require('http');
const snapshot = require('./helpers/dataSnapshot').take();
require('./helpers/openJobs')(); // seed deadlines move with real time
const app = require('../server');

const PORT = 3459;
const RASHED = 'USR-1';
const SIAM = 'USR-2';
const MEHRAB = 'USR-3';
const SAAD = 'USR-4';
const CAND = 'CAN-1003';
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

const notesOf = (as, q = '') => request('GET', `/api/candidates/${CAND}/notes${q}`, { as });
const post = (as, json) => request('POST', `/api/candidates/${CAND}/notes`, { as, json });
const unread = async as => (await request('GET', '/api/notifications', { as })).body.unread;

async function run() {
  console.log('--- HireIQ F16: Hiring Team Collaboration & Internal Notes — Verification Suite ---');
  const server = app.listen(PORT);

  try {
    /* ---------------- Team members & access ---------------- */
    console.log('\n[1] Team members & access');
    const users = await request('GET', '/api/users');
    check('Lists the 4 team members with roles', users.status === 200 && users.body.count === 4 && users.body.data.every(u => u.username && u.role));
    const me = await request('GET', '/api/users/me', { as: SAAD });
    check('/me resolves the X-User-Id header', me.body.data && me.body.data.username === 'saad');
    const nobody = await request('GET', '/api/users/me');
    check('/me without a header returns no user', nobody.status === 200 && nobody.body.data === null);
    const anon = await notesOf(null);
    check('Notes require a team member (401)', anon.status === 401);
    const fake = await notesOf('USR-99');
    check('Unknown user id is rejected (401)', fake.status === 401);
    const anonNotif = await request('GET', '/api/notifications');
    check('Notifications require a team member (401)', anonNotif.status === 401);
    const health = await request('GET', '/api/health');
    check('Health endpoint lists F16', health.body.features.some(f => (f.id || f) === 'F16'));
    const candidate = await request('GET', `/api/candidates/${CAND}`);
    check('Candidate profile never embeds notes', candidate.status === 200 && candidate.body.data.notes === undefined);

    /* ---------------- Posting & mentions ---------------- */
    console.log('\n[2] Posting notes & @mentions');
    const saadBefore = await unread(SAAD);
    const rashedBefore = await unread(RASHED);
    const n1 = await post(SIAM, { body: 'Strong NLP background. @saad please run the technical round, and @Rashed check remote hiring. @ghost', application_id: 'APP-1004' });
    check('Team note posted (201)', n1.status === 201 && n1.body.data.visibility === 'team');
    check('Mentions resolved to users (case-insensitive)', JSON.stringify(n1.body.data.mentions.sort()) === JSON.stringify([RASHED, SAAD].sort()));
    check('Unknown @names are reported, not notified', JSON.stringify(n1.body.unknown_mentions) === JSON.stringify(['ghost']));
    check('Note linked to the application', n1.body.data.application_id === 'APP-1004');
    check('Mentioned users get a notification', (await unread(SAAD)) === saadBefore + 1 && (await unread(RASHED)) === rashedBefore + 1);
    const siamNotif = (await request('GET', '/api/notifications', { as: SIAM })).body.data;
    check('Author is not notified about their own note', !siamNotif.some(n => n.note_id === n1.body.data.id));
    const emailLike = await post(SIAM, { body: 'Contact via team@saad.com only' });
    check('Email addresses are not treated as mentions', emailLike.status === 201 && emailLike.body.data.mentions.length === 0);

    const empty = await post(SIAM, { body: '   ' });
    check('Empty note rejected (400)', empty.status === 400);
    const tooLong = await post(SIAM, { body: 'x'.repeat(2001) });
    check('Over 2000 characters rejected (400)', tooLong.status === 400);
    const badVis = await post(SIAM, { body: 'hi', visibility: 'public' });
    check('Unknown visibility rejected (400)', badVis.status === 400);
    const badApp = await post(SIAM, { body: 'hi', application_id: 'APP-1001' });
    check("Another candidate's application rejected (400)", badApp.status === 400);
    const noCand = await request('POST', '/api/candidates/CAN-9999/notes', { as: SIAM, json: { body: 'hi' } });
    check('Unknown candidate (404)', noCand.status === 404);

    /* ---------------- Privacy ---------------- */
    console.log('\n[3] Private notes');
    const priv = await post(SIAM, { body: 'Personal reminder: compare with last year\'s ML hire.', visibility: 'private' });
    check('Private note saved', priv.status === 201 && priv.body.data.visibility === 'private');
    const privMention = await post(SIAM, { body: 'secret for @saad', visibility: 'private' });
    check('Mentions are refused in private notes (400)', privMention.status === 400);
    const asSiam = await notesOf(SIAM);
    const asSaad = await notesOf(SAAD);
    check('Author sees their private note', asSiam.body.data.some(n => n.id === priv.body.data.id));
    check('Teammates cannot see it', !asSaad.body.data.some(n => n.id === priv.body.data.id));
    check('Counts reflect what each viewer can see', asSiam.body.counts.private === 1 && asSaad.body.counts.private === 0);
    const editOther = await request('PUT', `/api/notes/${priv.body.data.id}`, { as: SAAD, json: { body: 'hack' } });
    check("A teammate gets 404 for someone else's private note", editOther.status === 404);
    const replyPriv = await post(SAAD, { body: 'reply', parent_id: priv.body.data.id });
    check('Cannot reply to a private note', replyPriv.status === 404);
    const timeline = (await request('GET', `/api/candidates/${CAND}/timeline?type=note_added`)).body.data;
    check('Team notes appear in the candidate history', timeline.some(e => e.related.note_id === n1.body.data.id));
    check('Private notes stay out of the shared history', !timeline.some(e => e.related.note_id === priv.body.data.id));
    const counts = await request('GET', '/api/notes/counts', { as: SAAD });
    check('Note counts per candidate exclude hidden notes', counts.body.data[CAND] === asSaad.body.counts.total);

    /* ---------------- Replies ---------------- */
    console.log('\n[4] Replies');
    const siamBefore = await unread(SIAM);
    const r1 = await post(SAAD, { body: 'Happy to. Booking Thursday 3pm.', parent_id: n1.body.data.id, visibility: 'private' });
    check('Reply posted and forced to team visibility', r1.status === 201 && r1.body.data.parent_id === n1.body.data.id && r1.body.data.visibility === 'team');
    check('Reply inherits the application', r1.body.data.application_id === 'APP-1004');
    check('Note author is notified of the reply', (await unread(SIAM)) === siamBefore + 1);
    const r2 = await post(MEHRAB, { body: 'Thanks @siam', parent_id: n1.body.data.id });
    const siamNotes = (await request('GET', '/api/notifications', { as: SIAM })).body.data.filter(n => n.note_id === r2.body.data.id);
    check('Mention + reply to the same person sends one notification', siamNotes.length === 1 && siamNotes[0].type === 'mention');
    const nested = await post(SIAM, { body: 'nested', parent_id: r1.body.data.id });
    check('Replies to replies rejected (400)', nested.status === 400);
    const thread = (await notesOf(RASHED)).body.data.find(t => t.id === n1.body.data.id);
    check('Thread shows replies oldest first', thread.replies.length === 2 && thread.replies[0].id === r1.body.data.id);

    /* ---------------- Edit, pin, delete ---------------- */
    console.log('\n[5] Edit, pin & delete');
    const notOwner = await request('PUT', `/api/notes/${n1.body.data.id}`, { as: SAAD, json: { body: 'changed' } });
    check('Only the author can edit (403)', notOwner.status === 403);
    const mehrabBefore = await unread(MEHRAB);
    const saadBeforeEdit = await unread(SAAD);
    const edited = await request('PUT', `/api/notes/${n1.body.data.id}`, { as: SIAM, json: { body: 'Strong NLP background. @saad technical round; @mehrab please approve remote hiring.' } });
    check('Author edits a note', edited.status === 200 && edited.body.data.edited === true);
    check('Edit notifies only newly mentioned people', (await unread(MEHRAB)) === mehrabBefore + 1 && (await unread(SAAD)) === saadBeforeEdit);

    const pin = await request('PATCH', `/api/notes/${n1.body.data.id}/pin`, { as: RASHED, json: { pinned: true } });
    check('Any teammate can pin a team note', pin.status === 200 && pin.body.data.pinned);
    const list = (await notesOf(SAAD)).body.data;
    check('Pinned notes are listed first', list[0].id === n1.body.data.id);
    const pinReply = await request('PATCH', `/api/notes/${r1.body.data.id}/pin`, { as: SIAM, json: { pinned: true } });
    check('Replies cannot be pinned (400)', pinReply.status === 400);
    const pinBad = await request('PATCH', `/api/notes/${n1.body.data.id}/pin`, { as: SIAM, json: { pinned: 'yes' } });
    check('pinned must be a boolean (400)', pinBad.status === 400);

    const byApp = await notesOf(SIAM, '?application_id=APP-1004');
    check('Filter notes by application', byApp.body.data.every(n => n.application_id === 'APP-1004') && byApp.body.data.length >= 1);
    const general = await notesOf(SIAM, '?application_id=general');
    check('Filter general notes', general.body.data.every(n => !n.application_id) && general.body.data.length >= 1);

    const delOther = await request('DELETE', `/api/notes/${n1.body.data.id}`, { as: RASHED });
    check('Only the author can delete (403)', delOther.status === 403);
    const softDel = await request('DELETE', `/api/notes/${n1.body.data.id}`, { as: SIAM });
    check('Deleting a note with replies keeps the replies', softDel.status === 200 && /replies kept/.test(softDel.body.message));
    const afterSoft = (await notesOf(SAAD)).body.data.find(t => t.id === n1.body.data.id);
    check('Deleted note shows as removed with its replies', afterSoft && afterSoft.deleted && afterSoft.body === '' && afterSoft.replies.length === 2);
    const mentionGone = (await request('GET', '/api/notifications', { as: SAAD })).body.data.some(n => n.note_id === n1.body.data.id);
    check("Deleted note's notifications are removed", !mentionGone);
    const hardDel = await request('DELETE', `/api/notes/${priv.body.data.id}`, { as: SIAM });
    check('Deleting a note without replies removes it', hardDel.status === 200 && !(await notesOf(SIAM)).body.data.some(n => n.id === priv.body.data.id));
    const twice = await request('DELETE', `/api/notes/${priv.body.data.id}`, { as: SIAM });
    check('Deleting again returns 404', twice.status === 404);

    /* ---------------- Notifications ---------------- */
    console.log('\n[6] Notifications');
    const saadList = await request('GET', '/api/notifications', { as: SAAD });
    check('Notification includes candidate name and actor', saadList.body.data.length > 0 && saadList.body.data[0].candidate_name && saadList.body.data[0].actor_name);
    const unreadOnly = await request('GET', '/api/notifications?unread=true', { as: SAAD });
    check('Unread filter', unreadOnly.body.data.every(n => !n.read));
    const one = saadList.body.data.find(n => !n.read);
    if (one) {
      const markOne = await request('POST', '/api/notifications/read', { as: SAAD, json: { ids: [one.id] } });
      check('Mark one notification read', markOne.status === 200 && markOne.body.unread === saadList.body.unread - 1);
    }
    const rashedUnread = await unread(RASHED);
    const markAll = await request('POST', '/api/notifications/read', { as: SAAD, json: {} });
    check('Mark all read', markAll.body.unread === 0);
    check("Marking read only affects your own notifications", rashedUnread > 0 && (await unread(RASHED)) === rashedUnread);

    /* ---------------- Actor in candidate history (F14 integration) ---------------- */
    console.log('\n[7] Team member recorded in history');
    await request('PATCH', '/api/applications/APP-1004/stage', { as: MEHRAB, json: { stage: 'Screening' } });
    const events = (await request('GET', `/api/candidates/${CAND}/timeline?type=stage_changed`)).body.data;
    check('Stage change records the acting team member', events[0] && events[0].actor.name === 'Mehrab Arefin');

    /* ---------------- Merge carries notes ---------------- */
    console.log('\n[8] Notes follow a profile merge');
    const farhans = (await request('GET', '/api/candidates?search=farhan')).body.data;
    const [keep, drop] = farhans;
    const noteOnDrop = await request('POST', `/api/candidates/${drop.id}/notes`, { as: SIAM, json: { body: 'Note on the duplicate profile' } });
    await request('POST', `/api/candidates/${keep.id}/merge`, { as: SIAM, json: { source_id: drop.id } });
    const keptNotes = (await request('GET', `/api/candidates/${keep.id}/notes`, { as: SIAM })).body.data;
    check('Notes move to the merged profile', keptNotes.some(n => n.id === noteOnDrop.body.data.id));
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
