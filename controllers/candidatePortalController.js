const fs = require('fs');
const path = require('path');
const JobPosting = require('../models/JobPosting');
const Candidate = require('../models/Candidate');
const Application = require('../models/Application');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'resumes');
const ALLOWED_EXTENSIONS = ['.pdf', '.docx'];
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream'
];
const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function sanitizeFilename(fileName) {
  return path.basename(String(fileName || '')).replace(/[^a-zA-Z0-9._-]/g, '_');
}

// GET /api/portal/metrics
exports.getPortalMetrics = async (req, res) => {
  try {
    const openJobs = JobPosting.findWithFilters({ status: 'Published' });
    const applications = Application.getAll();
    const candidates = Candidate.getAll();
    const departments = new Set(openJobs.map(j => j.department).filter(Boolean));
    const locations = new Set(openJobs.map(j => j.location).filter(Boolean));

    return res.status(200).json({
      success: true,
      data: {
        open_jobs: openJobs.length,
        departments_count: departments.size,
        locations_count: locations.size,
        total_applications: applications.length,
        total_candidates: candidates.length
      }
    });
  } catch (error) {
    console.error('Error fetching portal metrics:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving portal metrics' });
  }
};

// GET /api/portal/jobs
exports.getOpenJobs = async (req, res) => {
  try {
    const { department, location, job_type, search } = req.query;

    // Only Published (open) jobs are visible in the Candidate Application Portal
    const allOpenJobs = JobPosting.findWithFilters({ status: 'Published' });
    const filteredJobs = JobPosting.findWithFilters({
      status: 'Published',
      department,
      location,
      job_type,
      search
    });

    const departments = [...new Set(allOpenJobs.map(j => j.department).filter(Boolean))].sort();
    const locations = [...new Set(allOpenJobs.map(j => j.location).filter(Boolean))].sort();
    const job_types = [...new Set(allOpenJobs.map(j => j.job_type).filter(Boolean))].sort();

    return res.status(200).json({
      success: true,
      count: filteredJobs.length,
      filters: { departments, locations, job_types },
      data: filteredJobs
    });
  } catch (error) {
    console.error('Error fetching open jobs:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving open jobs' });
  }
};

// GET /api/portal/jobs/:id
exports.getOpenJobById = async (req, res) => {
  try {
    const job = JobPosting.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Job posting not found' });
    }
    return res.status(200).json({
      success: true,
      data: {
        ...job,
        is_open: job.status === 'Published'
      }
    });
  } catch (error) {
    console.error('Error fetching job details:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving job details' });
  }
};

// POST /api/portal/applications
exports.submitApplication = async (req, res) => {
  try {
    const {
      job_posting_id,
      full_name,
      candidate_name,
      email,
      phone,
      gender,
      age,
      photo_url,
      education,
      experience_years,
      skills,
      resume_file_name,
      resume_mime_type,
      resume_size,
      resume_base64,
      cover_letter
    } = req.body;

    const applicantName = (full_name || candidate_name || '').trim();

    if (!job_posting_id) {
      return res.status(400).json({ success: false, message: 'Target job posting ID is required' });
    }
    if (!applicantName) {
      return res.status(400).json({ success: false, message: 'Full name is required' });
    }
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'A valid email address is required' });
    }
    if (!phone || Candidate.normalizePhone(phone).length < 7) {
      return res.status(400).json({ success: false, message: 'A valid phone number (at least 7 digits) is required' });
    }
    if (!cover_letter || String(cover_letter).trim() === '') {
      return res.status(400).json({ success: false, message: 'Cover letter is required' });
    }

    // Verify target job exists and is open
    const job = JobPosting.findById(job_posting_id);
    if (!job) {
      return res.status(404).json({ success: false, message: `Job posting ${job_posting_id} was not found` });
    }
    if (job.status !== 'Published') {
      return res.status(400).json({
        success: false,
        message: `Applications are closed for "${job.title}" (current status: ${job.status})`
      });
    }

    // Validate PDF/DOCX resume upload or metadata
    if (!resume_file_name || String(resume_file_name).trim() === '') {
      return res.status(400).json({ success: false, message: 'Resume file (PDF or DOCX) is required' });
    }

    const safeFileName = sanitizeFilename(resume_file_name);
    const ext = path.extname(safeFileName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resume format. Only PDF (.pdf) and Word (.docx) files are accepted'
      });
    }

    if (resume_mime_type && !ALLOWED_MIME_TYPES.includes(String(resume_mime_type).toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resume MIME type. Only PDF and DOCX documents are accepted'
      });
    }

    const inferredMime =
      resume_mime_type ||
      (ext === '.docx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'application/pdf');

    // Duplicate check: block same job by email AND phone
    const duplicateCheck = Application.findDuplicate(job_posting_id, email, phone);
    if (duplicateCheck) {
      const matchedLabel = duplicateCheck.matchedBy.join(' and ');
      return res.status(409).json({
        success: false,
        code: 'DUPLICATE_APPLICATION',
        matched_by: duplicateCheck.matchedBy,
        existing_application_id: duplicateCheck.existingApplication.id,
        message: `Duplicate application blocked: an application for "${job.title}" (${job.id}) already exists with the same ${matchedLabel} (Tracking ID: ${duplicateCheck.existingApplication.id}).`
      });
    }

    // Handle optional base64 resume file storage
    let storedPath = `uploads/resumes/${safeFileName}`;
    let finalSize = Number(resume_size) || 0;

    if (resume_base64 && typeof resume_base64 === 'string' && resume_base64.trim() !== '') {
      const cleanBase64 = resume_base64.includes(',') ? resume_base64.split(',').pop() : resume_base64;
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length > MAX_RESUME_BYTES) {
        return res.status(400).json({
          success: false,
          message: 'Resume file exceeds maximum allowed size of 5 MB'
        });
      }
      if (!fs.existsSync(UPLOAD_DIR)) {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      }
      const storedFileName = `${Date.now()}_${safeFileName}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, storedFileName), buffer);
      storedPath = `uploads/resumes/${storedFileName}`;
      finalSize = buffer.length;
    } else if (finalSize > MAX_RESUME_BYTES) {
      return res.status(400).json({
        success: false,
        message: 'Resume file exceeds maximum allowed size of 5 MB'
      });
    }

    // Persist candidate profile and application
    const candidate = Candidate.findOrCreate({
      full_name: applicantName,
      email,
      phone,
      gender,
      age,
      photo_url,
      education,
      experience_years,
      skills
    });

    const application = Application.create({
      job_posting_id: job.id,
      candidate_id: candidate.id,
      candidate_name: candidate.full_name,
      candidate_email: candidate.email,
      candidate_phone: candidate.phone,
      resume_file_name: safeFileName,
      resume_mime_type: inferredMime,
      resume_size: finalSize,
      resume_path: storedPath,
      cover_letter
    });

    return res.status(201).json({
      success: true,
      message: `Application submitted successfully! Your tracking ID is ${application.id}.`,
      data: {
        ...application,
        job_title: job.title,
        department: job.department,
        location: job.location,
        job_type: job.job_type
      }
    });
  } catch (error) {
    console.error('Error submitting application:', error);
    return res.status(500).json({ success: false, message: 'Server error submitting application' });
  }
};

// GET /api/portal/applications/track
exports.trackApplications = async (req, res) => {
  try {
    const { application_id, email, phone } = req.query;

    if (!application_id && !email && !phone) {
      return res.status(400).json({
        success: false,
        message: 'Provide an application_id, email, or phone number to track application status'
      });
    }

    const matches = Application.track({ application_id, email, phone });
    return res.status(200).json({
      success: true,
      count: matches.length,
      data: matches
    });
  } catch (error) {
    console.error('Error tracking applications:', error);
    return res.status(500).json({ success: false, message: 'Server error tracking applications' });
  }
};

// GET /api/portal/applications/:id
exports.getApplicationStatusById = async (req, res) => {
  try {
    const matches = Application.track({ application_id: req.params.id });
    if (matches.length === 0) {
      return res.status(404).json({ success: false, message: `Application ${req.params.id} not found` });
    }
    return res.status(200).json({
      success: true,
      data: matches[0]
    });
  } catch (error) {
    console.error('Error fetching application status:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving application status' });
  }
};
