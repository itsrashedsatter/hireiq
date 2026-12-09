/**
 * Test helper: the seed job postings have fixed deadlines, so they close
 * themselves as real time passes (F2 auto-close). Tests that apply to a
 * job would then start failing on a later date. This moves the deadlines
 * of the jobs the tests use far into the future and reopens any that were
 * auto-closed. JOB-1004 stays closed on purpose: tests use it as "a closed job".
 *
 * Call it after dataSnapshot.take() and BEFORE requiring the server;
 * snapshot.restore() puts the real data back.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'data', 'job_postings.json');
const KEEP_OPEN = ['JOB-1001', 'JOB-1002', 'JOB-1003'];

module.exports = function openTestJobs() {
  const jobs = JSON.parse(fs.readFileSync(FILE, 'utf-8'));
  for (const job of jobs) {
    if (!KEEP_OPEN.includes(job.id)) continue;
    job.deadline = '2099-12-31';
    if (job.status === 'Closed') job.status = 'Published';
    delete job.auto_closed;
    delete job.closed_reason;
  }
  fs.writeFileSync(FILE, JSON.stringify(jobs, null, 2));
};
