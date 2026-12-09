/**
 * Never-reused record ids (F4 / F14).
 *
 * Working out the next id as "highest existing + 1" reuses a number when
 * the newest record is deleted or merged away, so old history entries end
 * up pointing at a different record. This keeps the last id issued for
 * each prefix in data/id_counters.json and only ever counts up.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const { readCollection, writeCollection } = require('./database');

const COLLECTION = 'id_counters';
const START = 1000;

function numberOf(id, prefix) {
  const n = parseInt(String(id).replace(`${prefix}-`, ''), 10);
  return Number.isFinite(n) ? n : START;
}

/**
 * @param {string} prefix          e.g. 'CAN'
 * @param {Array<{id:string}>} existing  current records, so the counter
 *                                 never falls behind data added by hand
 */
function nextId(prefix, existing = []) {
  const counters = readCollection(COLLECTION);
  const store = Array.isArray(counters) ? {} : counters;
  const highestNow = existing.reduce((m, r) => Math.max(m, numberOf(r.id, prefix)), START);
  const next = Math.max(store[prefix] || START, highestNow) + 1;
  store[prefix] = next;
  writeCollection(COLLECTION, store);
  return `${prefix}-${next}`;
}

module.exports = { nextId };
