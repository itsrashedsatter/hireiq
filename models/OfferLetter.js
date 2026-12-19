const crypto = require('crypto');
const { readCollection, writeCollection } = require('../config/database');
const Application = require('./Application');
const Candidate = require('./Candidate');
const JobPosting = require('./JobPosting');

const VALID_STATUSES = [
  'Pending Approval',
  'Approved',
  'Rejected',
  'Accepted',
  'Declined',
  'Expired'
];

class OfferLetter {
  static getAll() {
    return readCollection('offer_letters');
  }

  static _generateNextId(offers) {
    let maxNum = 1000;
    for (const o of offers) {
      const match = /^OFR-(\d+)$/i.exec(o.id || '');
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
    return `OFR-${maxNum + 1}`;
  }

  static generateSecureToken() {
    return crypto.randomBytes(24).toString('hex');
  }

  static isPastExpiry(expiryDate) {
    if (!expiryDate) return false;
    const expiryEnd = new Date(`${expiryDate}T23:59:59`);
    if (Number.isNaN(expiryEnd.getTime())) return false;
    return expiryEnd < new Date();
  }

  // Automatically transitions Approved offers past their expiry_date to Expired
  static checkAndMarkExpired() {
    const offers = this.getAll();
    let changed = false;
    const nowIso = new Date().toISOString();

    for (const offer of offers) {
      if (offer.status === 'Approved' && this.isPastExpiry(offer.expiry_date)) {
        offer.status = 'Expired';
        offer.updated_at = nowIso;
        changed = true;
      }
    }

    if (changed) {
      writeCollection('offer_letters', offers);
    }
    return offers;
  }

  static _enrich(offer, appsMap, candsMap, jobsMap) {
    const app = appsMap[offer.application_id] || null;
    const cand = candsMap[offer.candidate_id] || (app ? candsMap[app.candidate_id] : null);
    const job = jobsMap[offer.job_id] || (app ? jobsMap[app.job_posting_id] : null);

    return {
      ...offer,
      candidate_name: cand ? cand.full_name : (app ? app.candidate_name : 'Unknown Candidate'),
      candidate_email: cand ? cand.email : (app ? app.candidate_email : ''),
      candidate_phone: cand ? cand.phone : (app ? app.candidate_phone : ''),
      job_title: job ? job.title : offer.role,
      department: job ? job.department : 'General',
      location: job ? (job.location || 'Dhaka (Hybrid)') : 'Dhaka (Hybrid)',
      job_type: job ? (job.job_type || 'Full-time') : 'Full-time',
      application_status: app ? app.status : 'Unknown'
    };
  }

  static _buildLookupMaps() {
    const appsMap = {};
    for (const a of Application.getAll()) appsMap[a.id] = a;
    const candsMap = {};
    for (const c of Candidate.getAll()) candsMap[c.id] = c;
    const jobsMap = {};
    for (const j of JobPosting.getAll()) jobsMap[j.id] = j;
    return { appsMap, candsMap, jobsMap };
  }

  static findWithFilters({ status, search } = {}) {
    const offers = this.checkAndMarkExpired();
    const { appsMap, candsMap, jobsMap } = this._buildLookupMaps();

    let results = offers.map(o => this._enrich(o, appsMap, candsMap, jobsMap));

    if (status && status !== 'All') {
      results = results.filter(o => o.status.toLowerCase() === status.toLowerCase());
    }

    if (search && search.trim() !== '') {
      const q = search.trim().toLowerCase();
      results = results.filter(o => {
        return (
          (o.id && o.id.toLowerCase().includes(q)) ||
          (o.application_id && o.application_id.toLowerCase().includes(q)) ||
          (o.candidate_name && o.candidate_name.toLowerCase().includes(q)) ||
          (o.candidate_email && o.candidate_email.toLowerCase().includes(q)) ||
          (o.role && o.role.toLowerCase().includes(q)) ||
          (o.department && o.department.toLowerCase().includes(q)) ||
          (o.salary && o.salary.toLowerCase().includes(q))
        );
      });
    }

    results.sort((a, b) => new Date(b.created_at || b.approved_at || 0) - new Date(a.created_at || a.approved_at || 0));
    return results;
  }

  static findById(id) {
    const offers = this.checkAndMarkExpired();
    const offer = offers.find(o => o.id === id);
    if (!offer) return null;

    const { appsMap, candsMap, jobsMap } = this._buildLookupMaps();
    return this._enrich(offer, appsMap, candsMap, jobsMap);
  }

  static findByToken(token) {
    if (!token) return null;
    const offers = this.checkAndMarkExpired();
    const offer = offers.find(o => o.secure_token && o.secure_token === token);
    if (!offer) return null;

    const { appsMap, candsMap, jobsMap } = this._buildLookupMaps();
    return this._enrich(offer, appsMap, candsMap, jobsMap);
  }

  static findActiveByApplicationId(applicationId) {
    const offers = this.checkAndMarkExpired();
    return offers.find(
      o =>
        o.application_id === applicationId &&
        ['Pending Approval', 'Approved', 'Accepted'].includes(o.status)
    ) || null;
  }

  static create(data) {
    const offers = this.getAll();
    const newId = this._generateNextId(offers);
    const timestamp = new Date().toISOString();

    const newOffer = {
      id: newId,
      application_id: data.application_id,
      candidate_id: data.candidate_id,
      job_id: data.job_id,
      role: data.role.trim(),
      salary: data.salary.trim(),
      start_date: data.start_date.trim(),
      expiry_date: data.expiry_date.trim(),
      status: 'Pending Approval',
      secure_token: null,
      created_by: (data.created_by || 'Rashed Satter').trim(),
      approved_by: null,
      approved_at: null,
      responded_at: null,
      rejection_reason: null,
      created_at: timestamp,
      updated_at: timestamp
    };

    offers.push(newOffer);
    writeCollection('offer_letters', offers);
    return this.findById(newId);
  }

  static approve(id, { approved_by = 'Elena Rostova' } = {}) {
    const offers = this.checkAndMarkExpired();
    const index = offers.findIndex(o => o.id === id);
    if (index === -1) return null;

    const current = offers[index];
    if (current.status !== 'Pending Approval') {
      throw new Error(`Only offers in Pending Approval status can be approved (current status: ${current.status})`);
    }

    const previousStatus = current.status;
    const timestamp = new Date().toISOString();

    current.status = 'Approved';
    current.approved_by = approved_by.trim();
    current.approved_at = timestamp;
    current.secure_token = this.generateSecureToken();
    current.rejection_reason = null;
    current.updated_at = timestamp;

    offers[index] = current;
    writeCollection('offer_letters', offers);

    return {
      previousStatus,
      offer: this.findById(id)
    };
  }

  static reject(id, { approved_by = 'Elena Rostova', rejection_reason } = {}) {
    const offers = this.checkAndMarkExpired();
    const index = offers.findIndex(o => o.id === id);
    if (index === -1) return null;

    const current = offers[index];
    if (current.status !== 'Pending Approval') {
      throw new Error(`Only offers in Pending Approval status can be rejected (current status: ${current.status})`);
    }
    if (!rejection_reason || String(rejection_reason).trim() === '') {
      throw new Error('A rejection reason is required when rejecting an offer');
    }

    const previousStatus = current.status;
    const timestamp = new Date().toISOString();

    current.status = 'Rejected';
    current.approved_by = approved_by.trim();
    current.approved_at = timestamp;
    current.rejection_reason = String(rejection_reason).trim();
    current.secure_token = null;
    current.updated_at = timestamp;

    offers[index] = current;
    writeCollection('offer_letters', offers);

    return {
      previousStatus,
      offer: this.findById(id)
    };
  }

  static respondByToken(token, decision) {
    if (!['Accepted', 'Declined'].includes(decision)) {
      return { ok: false, statusCode: 400, code: 'INVALID_DECISION', error: 'Decision must be Accepted or Declined' };
    }

    const offers = this.checkAndMarkExpired();
    const index = offers.findIndex(o => o.secure_token && o.secure_token === token);
    if (index === -1) {
      return { ok: false, statusCode: 404, code: 'INVALID_TOKEN', error: 'Invalid or unrecognized offer response link' };
    }

    const current = offers[index];

    if (current.status === 'Accepted' || current.status === 'Declined') {
      return {
        ok: false,
        statusCode: 409,
        code: 'ALREADY_RESPONDED',
        error: `This offer has already been ${current.status.toLowerCase()} on ${current.responded_at}`
      };
    }

    if (current.status === 'Expired' || this.isPastExpiry(current.expiry_date)) {
      if (current.status !== 'Expired') {
        current.status = 'Expired';
        current.updated_at = new Date().toISOString();
        offers[index] = current;
        writeCollection('offer_letters', offers);
      }
      return {
        ok: false,
        statusCode: 400,
        code: 'OFFER_EXPIRED',
        error: `This offer expired on ${current.expiry_date} and can no longer be accepted or declined`
      };
    }

    if (current.status !== 'Approved') {
      return {
        ok: false,
        statusCode: 400,
        code: 'INVALID_STATE',
        error: `This offer is not open for candidate response (current status: ${current.status})`
      };
    }

    const timestamp = new Date().toISOString();
    current.status = decision;
    current.responded_at = timestamp;
    current.updated_at = timestamp;

    offers[index] = current;
    writeCollection('offer_letters', offers);

    return {
      ok: true,
      offer: this.findById(current.id)
    };
  }

  static getSummaryMetrics() {
    const offers = this.checkAndMarkExpired();
    const metrics = {
      total: offers.length,
      pending_approval: 0,
      approved: 0,
      accepted: 0,
      declined: 0,
      rejected: 0,
      expired: 0
    };

    for (const o of offers) {
      if (o.status === 'Pending Approval') metrics.pending_approval++;
      else if (o.status === 'Approved') metrics.approved++;
      else if (o.status === 'Accepted') metrics.accepted++;
      else if (o.status === 'Declined') metrics.declined++;
      else if (o.status === 'Rejected') metrics.rejected++;
      else if (o.status === 'Expired') metrics.expired++;
    }

    return metrics;
  }
}

OfferLetter.VALID_STATUSES = VALID_STATUSES;
module.exports = OfferLetter;
