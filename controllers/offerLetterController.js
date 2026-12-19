const PDFDocument = require('pdfkit');
const OfferLetter = require('../models/OfferLetter');
const Application = require('../models/Application');
const Candidate = require('../models/Candidate');
const JobPosting = require('../models/JobPosting');
const AuditLog = require('../models/AuditLog');
const emailService = require('../services/emailService');

function streamOfferPdf(offer, res) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="HireIQ_Offer_${offer.id}.pdf"`);

  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  doc.pipe(res);

  // Header Banner
  doc.rect(0, 0, doc.page.width, 105).fill('#1e3a8a');
  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(22)
    .text('HireIQ', 50, 30);
  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor('#bfdbfe')
    .text('Formal Offer of Employment  |  AI-Powered Recruitment & ATS', 50, 58);

  // Offer Meta Bar
  const issuedDate = (offer.approved_at || offer.created_at || new Date().toISOString()).split('T')[0];
  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(10)
    .text(`Offer Reference: ${offer.id}`, 50, 125)
    .text(`Date Issued: ${issuedDate}`, 250, 125)
    .text(`Status: ${offer.status}`, 420, 125);

  doc
    .moveTo(50, 145)
    .lineTo(545, 145)
    .strokeColor('#cbd5e1')
    .lineWidth(1)
    .stroke();

  // Salutation & Opening Paragraph
  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(`Dear ${offer.candidate_name},`, 50, 165);

  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor('#334155')
    .text(
      `We are pleased to extend to you a formal offer of employment with HireIQ for the position of ${offer.role} within our ${offer.department} department. After reviewing your qualifications and interview performance, we are confident that your expertise will make a meaningful impact on our team.`,
      50,
      192,
      { width: 495, lineGap: 4 }
    );

  // Summary Box
  const boxTop = 275;
  doc
    .roundedRect(50, boxTop, 495, 175, 8)
    .fillAndStroke('#f8fafc', '#cbd5e1');

  doc
    .fillColor('#1e3a8a')
    .font('Helvetica-Bold')
    .fontSize(12)
    .text('Employment Offer Summary', 68, boxTop + 16);

  const rows = [
    ['Candidate Name:', offer.candidate_name],
    ['Candidate Email:', offer.candidate_email || 'N/A'],
    ['Position / Role:', offer.role],
    ['Department & Location:', `${offer.department} (${offer.location} - ${offer.job_type})`],
    ['Annual Compensation:', offer.salary],
    ['Proposed Start Date:', offer.start_date],
    ['Offer Expiry Date:', offer.expiry_date]
  ];

  let y = boxTop + 42;
  for (const [label, value] of rows) {
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor('#475569')
      .text(label, 68, y, { width: 150 });
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#0f172a')
      .text(String(value), 225, y, { width: 300 });
    y += 18;
  }

  // Terms & Instructions
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor('#0f172a')
    .text('Offer Terms & Acceptance', 50, 475);

  doc
    .font('Helvetica')
    .fontSize(10.5)
    .fillColor('#334155')
    .text(
      `This offer remains valid through ${offer.expiry_date}. To accept or decline this offer, please use the secure HireIQ candidate response link provided in your official offer email before the expiration date. Employment is contingent upon standard onboarding verification.`,
      50,
      496,
      { width: 495, lineGap: 4 }
    );

  // Signatures Section
  const sigTop = 580;
  doc
    .moveTo(50, sigTop)
    .lineTo(545, sigTop)
    .strokeColor('#e2e8f0')
    .stroke();

  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor('#0f172a')
    .text('Prepared By (Recruiter)', 50, sigTop + 16)
    .text('Approved By (HR Manager)', 225, sigTop + 16)
    .text('Candidate Response', 400, sigTop + 16);

  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#334155')
    .text(offer.created_by || 'Recruiter', 50, sigTop + 34)
    .text(offer.approved_by || 'Pending HR Approval', 225, sigTop + 34)
    .text(
      offer.responded_at
        ? `${offer.status} (${offer.responded_at.split('T')[0]})`
        : offer.status,
      400,
      sigTop + 34
    );

  // Footer
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#64748b')
    .text(
      `HireIQ ATS Official Document  •  Offer ${offer.id}  •  Application ${offer.application_id}  •  Job ${offer.job_id}`,
      50,
      760,
      { width: 495, align: 'center' }
    );

  doc.end();
}

// GET /api/offers/metrics
exports.getMetrics = async (req, res) => {
  try {
    const metrics = OfferLetter.getSummaryMetrics();
    return res.status(200).json({
      success: true,
      data: {
        ...metrics,
        valid_statuses: OfferLetter.VALID_STATUSES
      }
    });
  } catch (error) {
    console.error('Error fetching offer metrics:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving offer metrics' });
  }
};

// GET /api/offers/eligible-applications
exports.getEligibleApplications = async (req, res) => {
  try {
    const applications = Application.getAll().filter(a => a.status === 'Offer');
    const jobsMap = {};
    for (const j of JobPosting.getAll()) jobsMap[j.id] = j;
    const candsMap = {};
    for (const c of Candidate.getAll()) candsMap[c.id] = c;

    const data = applications.map(app => {
      const job = jobsMap[app.job_posting_id] || null;
      const cand = candsMap[app.candidate_id] || null;
      const activeOffer = OfferLetter.findActiveByApplicationId(app.id);
      return {
        id: app.id,
        candidate_id: app.candidate_id,
        candidate_name: cand ? cand.full_name : app.candidate_name,
        candidate_email: cand ? cand.email : app.candidate_email,
        job_id: app.job_posting_id,
        job_title: job ? job.title : 'Unknown Role',
        department: job ? job.department : 'General',
        salary_range: job ? job.salary_range : '',
        status: app.status,
        has_active_offer: Boolean(activeOffer),
        active_offer_id: activeOffer ? activeOffer.id : null
      };
    });

    return res.status(200).json({
      success: true,
      count: data.length,
      data
    });
  } catch (error) {
    console.error('Error fetching eligible applications:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving eligible applications' });
  }
};

// GET /api/offers
exports.getOffers = async (req, res) => {
  try {
    const { status, search } = req.query;
    const offers = OfferLetter.findWithFilters({ status, search });
    return res.status(200).json({
      success: true,
      count: offers.length,
      data: offers
    });
  } catch (error) {
    console.error('Error fetching offers:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving offer letters' });
  }
};

// POST /api/offers (Recruiter drafts offer for an application in Offer stage)
exports.draftOffer = async (req, res) => {
  try {
    const { application_id, role, salary, start_date, expiry_date, created_by } = req.body;

    if (!application_id) {
      return res.status(400).json({ success: false, message: 'application_id is required' });
    }
    if (!role || !String(role).trim()) {
      return res.status(400).json({ success: false, message: 'Offer role / job title is required' });
    }
    if (!salary || !String(salary).trim()) {
      return res.status(400).json({ success: false, message: 'Compensation / salary is required' });
    }
    if (!start_date || !String(start_date).trim()) {
      return res.status(400).json({ success: false, message: 'Start date is required' });
    }
    if (!expiry_date || !String(expiry_date).trim()) {
      return res.status(400).json({ success: false, message: 'Offer expiry date is required' });
    }

    const application = Application.findById(application_id);
    if (!application) {
      return res.status(404).json({ success: false, message: `Application ${application_id} was not found` });
    }

    if (application.status !== 'Offer') {
      return res.status(400).json({
        success: false,
        message: `Offers can only be drafted for applications in the Offer stage (${application.id} is currently ${application.status})`
      });
    }

    const existingActive = OfferLetter.findActiveByApplicationId(application.id);
    if (existingActive) {
      return res.status(409).json({
        success: false,
        message: `Application ${application.id} already has an active offer (${existingActive.id} - ${existingActive.status})`
      });
    }

    const offer = OfferLetter.create({
      application_id: application.id,
      candidate_id: application.candidate_id,
      job_id: application.job_posting_id,
      role,
      salary,
      start_date,
      expiry_date,
      created_by: created_by || 'Rashed Satter'
    });

    return res.status(201).json({
      success: true,
      message: `Offer ${offer.id} drafted and submitted for HR Manager approval`,
      data: offer
    });
  } catch (error) {
    console.error('Error drafting offer:', error);
    return res.status(500).json({ success: false, message: 'Server error drafting offer letter' });
  }
};

// PATCH /api/offers/:id/review (HR Manager approves or rejects a pending offer)
exports.reviewOffer = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, approved_by, actor_role, actor_id, rejection_reason, reason } = req.body;

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'action must be either "approve" or "reject"' });
    }

    const reviewerName = (approved_by || 'Elena Rostova').trim();
    const reviewerRole = (actor_role || 'HR Manager').trim();

    if (action === 'reject') {
      const rejectNote = (rejection_reason || reason || '').trim();
      if (!rejectNote) {
        return res.status(400).json({
          success: false,
          message: 'A rejection reason is required when rejecting an offer'
        });
      }

      let result;
      try {
        result = OfferLetter.reject(id, { approved_by: reviewerName, rejection_reason: rejectNote });
      } catch (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
      if (!result) {
        return res.status(404).json({ success: false, message: `Offer ${id} not found` });
      }

      const auditEntry = AuditLog.record({
        action: 'OFFER_APPROVAL',
        user: reviewerName,
        user_id: actor_id || 'USR-102',
        role: reviewerRole,
        target: `Offer ${result.offer.id} (${result.offer.application_id} - ${result.offer.role})`,
        old_value: result.previousStatus,
        new_value: 'Rejected',
        details: rejectNote
      });

      return res.status(200).json({
        success: true,
        message: `Offer ${result.offer.id} rejected by HR Manager`,
        data: result.offer,
        audit_log: auditEntry
      });
    }

    // Approve workflow
    let result;
    try {
      result = OfferLetter.approve(id, { approved_by: reviewerName });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    if (!result) {
      return res.status(404).json({ success: false, message: `Offer ${id} not found` });
    }

    const offer = result.offer;

    // 1. Log OFFER_APPROVAL in AuditLog
    const auditEntry = AuditLog.record({
      action: 'OFFER_APPROVAL',
      user: reviewerName,
      user_id: actor_id || 'USR-102',
      role: reviewerRole,
      target: `Offer ${offer.id} (${offer.application_id} - ${offer.role})`,
      old_value: result.previousStatus,
      new_value: `Approved (${offer.salary})`,
      details: `Approved offer for ${offer.candidate_name}; secure response link issued (expires ${offer.expiry_date}).`
    });

    // 2. Build secure candidate response link
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const responseLink = `${baseUrl}/offer-response.html?token=${offer.secure_token}`;

    // 3. Queue offer email via services/emailService.js
    const emailLog = await emailService.triggerOfferLetter({
      email: offer.candidate_email,
      name: offer.candidate_name,
      job_title: offer.role,
      salary: offer.salary,
      start_date: offer.start_date,
      offer_expiry: offer.expiry_date,
      offer_link: responseLink
    });

    return res.status(200).json({
      success: true,
      message: `Offer ${offer.id} approved, logged in Audit Trail, and email queued for ${offer.candidate_email}`,
      data: offer,
      response_link: responseLink,
      audit_log: auditEntry,
      email_log: emailLog
    });
  } catch (error) {
    console.error('Error reviewing offer:', error);
    return res.status(500).json({ success: false, message: 'Server error reviewing offer letter' });
  }
};

// GET /api/offers/respond/:token (Candidate views offer via secure token)
exports.getOfferByToken = async (req, res) => {
  try {
    const offer = OfferLetter.findByToken(req.params.token);
    if (!offer) {
      return res.status(404).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid or unrecognized offer response link'
      });
    }

    let canRespond = offer.status === 'Approved' && !OfferLetter.isPastExpiry(offer.expiry_date);
    let blockedReason = null;

    if (offer.status === 'Expired' || OfferLetter.isPastExpiry(offer.expiry_date)) {
      canRespond = false;
      blockedReason = `This offer expired on ${offer.expiry_date} and is no longer accepting responses.`;
    } else if (offer.status === 'Accepted' || offer.status === 'Declined') {
      canRespond = false;
      blockedReason = `You already ${offer.status.toLowerCase()} this offer on ${new Date(offer.responded_at).toLocaleString()}.`;
    } else if (offer.status !== 'Approved') {
      canRespond = false;
      blockedReason = `This offer is currently ${offer.status} and cannot be responded to.`;
    }

    return res.status(200).json({
      success: true,
      data: {
        id: offer.id,
        application_id: offer.application_id,
        candidate_name: offer.candidate_name,
        candidate_email: offer.candidate_email,
        role: offer.role,
        department: offer.department,
        location: offer.location,
        job_type: offer.job_type,
        salary: offer.salary,
        start_date: offer.start_date,
        expiry_date: offer.expiry_date,
        status: offer.status,
        approved_by: offer.approved_by,
        approved_at: offer.approved_at,
        responded_at: offer.responded_at,
        can_respond: canRespond,
        blocked_reason: blockedReason,
        pdf_url: `/api/offers/respond/${encodeURIComponent(offer.secure_token)}/pdf`
      }
    });
  } catch (error) {
    console.error('Error looking up offer token:', error);
    return res.status(500).json({ success: false, message: 'Server error loading offer details' });
  }
};

// GET /api/offers/respond/:token/pdf (Candidate downloads PDF via secure token)
exports.downloadOfferPdfByToken = async (req, res) => {
  try {
    const offer = OfferLetter.findByToken(req.params.token);
    if (!offer) {
      return res.status(404).json({ success: false, message: 'Invalid or unrecognized offer token' });
    }
    return streamOfferPdf(offer, res);
  } catch (error) {
    console.error('Error streaming offer PDF by token:', error);
    return res.status(500).json({ success: false, message: 'Server error generating offer PDF' });
  }
};

// POST /api/offers/respond/:token (Candidate Accepts or Declines)
exports.respondToOffer = async (req, res) => {
  try {
    const { decision } = req.body;
    const raw = String(decision || '').trim().toLowerCase();
    let normalized = null;
    if (raw === 'accept' || raw === 'accepted') normalized = 'Accepted';
    else if (raw === 'decline' || raw === 'declined') normalized = 'Declined';

    if (!normalized) {
      return res.status(400).json({
        success: false,
        message: 'decision must be "Accepted" (or "Accept") or "Declined" (or "Decline")'
      });
    }

    const result = OfferLetter.respondByToken(req.params.token, normalized);
    if (!result.ok) {
      return res.status(result.statusCode).json({
        success: false,
        code: result.code,
        message: result.error
      });
    }

    const offer = result.offer;
    let updatedApplication = null;

    if (normalized === 'Accepted') {
      const appUpdate = Application.updateStatus(offer.application_id, 'Hired', {
        updated_by: offer.candidate_name,
        note: `Candidate accepted formal employment offer (${offer.id}).`
      });
      updatedApplication = appUpdate ? appUpdate.application : null;

      AuditLog.record({
        action: 'STAGE_CHANGE',
        user: offer.candidate_name,
        role: 'Candidate',
        target: `Application ${offer.application_id} (${offer.job_id})`,
        old_value: appUpdate ? appUpdate.previousStatus : 'Offer',
        new_value: 'Hired',
        details: `Offer ${offer.id} accepted by candidate via secure response link.`
      });
    } else {
      const appUpdate = Application.updateStatus(offer.application_id, 'Rejected', {
        updated_by: offer.candidate_name,
        note: `Candidate declined formal employment offer (${offer.id}).`
      });
      updatedApplication = appUpdate ? appUpdate.application : null;

      AuditLog.record({
        action: 'HIRING_DECISION',
        user: offer.candidate_name,
        role: 'Candidate',
        target: `Offer ${offer.id} (${offer.application_id})`,
        old_value: 'Approved',
        new_value: 'Declined',
        details: `Offer ${offer.id} declined by candidate via secure response link.`
      });
    }

    return res.status(200).json({
      success: true,
      message:
        normalized === 'Accepted'
          ? `Congratulations! You have accepted offer ${offer.id}. Your application status is now Hired.`
          : `You have declined offer ${offer.id}. Thank you for your time with HireIQ.`,
      data: {
        ...offer,
        application_status: updatedApplication ? updatedApplication.status : offer.application_status
      }
    });
  } catch (error) {
    console.error('Error responding to offer:', error);
    return res.status(500).json({ success: false, message: 'Server error recording offer response' });
  }
};

// GET /api/offers/:id
exports.getOfferById = async (req, res) => {
  try {
    const offer = OfferLetter.findById(req.params.id);
    if (!offer) {
      return res.status(404).json({ success: false, message: `Offer ${req.params.id} not found` });
    }
    return res.status(200).json({ success: true, data: offer });
  } catch (error) {
    console.error('Error fetching offer:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving offer letter' });
  }
};

// GET /api/offers/:id/pdf
exports.downloadOfferPdf = async (req, res) => {
  try {
    const offer = OfferLetter.findById(req.params.id);
    if (!offer) {
      return res.status(404).json({ success: false, message: `Offer ${req.params.id} not found` });
    }
    return streamOfferPdf(offer, res);
  } catch (error) {
    console.error('Error generating offer PDF:', error);
    return res.status(500).json({ success: false, message: 'Server error generating PDF offer letter' });
  }
};
