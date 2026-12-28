const JobPosting = require('../models/JobPosting');
const Application = require('../models/Application');
const OfferLetter = require('../models/OfferLetter');
const Candidate = require('../models/Candidate');
const Interview = require('../models/Interview');
const InterviewScorecard = require('../models/InterviewScorecard');

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const OVERDUE_APP_DAYS = 7;
const PENDING_SCORECARD_DAYS = 2;
const EXPIRING_OFFER_DAYS = 3;

const SEVERITY_ORDER = {
  critical: 1,
  high: 2,
  medium: 3
};

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDaysBetweenDates(fromDateStr, toDateStr) {
  if (!fromDateStr || !toDateStr) return null;
  const fromParts = String(fromDateStr).slice(0, 10).split('-').map(Number);
  const toParts = String(toDateStr).slice(0, 10).split('-').map(Number);
  if (fromParts.length !== 3 || toParts.length !== 3) return null;
  if (fromParts.some(Number.isNaN) || toParts.some(Number.isNaN)) return null;

  const fromUtc = Date.UTC(fromParts[0], fromParts[1] - 1, fromParts[2]);
  const toUtc = Date.UTC(toParts[0], toParts[1] - 1, toParts[2]);
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

function normalizeAlertType(rawType) {
  const value = String(rawType || '').trim().toLowerCase();
  if (!value || value === 'all') return 'All';
  if (['overdue_applications', 'untouched_applications', 'applications'].includes(value)) {
    return 'overdue_applications';
  }
  if (['pending_scorecards', 'scorecards', 'feedback'].includes(value)) {
    return 'pending_scorecards';
  }
  if (['expiring_offers', 'offers'].includes(value)) {
    return 'expiring_offers';
  }
  return value;
}

// GET /api/dashboard/summary
exports.getSummary = async (req, res) => {
  try {
    const now = new Date();
    const rawDate = String(req.query.date || '').trim();
    const todayStr = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getLocalDateString(now);

    const rawDept = String(req.query.department || '').trim();
    const activeDepartment = rawDept && rawDept.toLowerCase() !== 'all' ? rawDept : 'All';
    const activeAlertType = normalizeAlertType(req.query.alert_type);

    // Load collections via existing & read-compatible models
    const allJobs = JobPosting.findWithFilters({});
    const allApplications = Application.getAll();
    const allOffers = OfferLetter.findWithFilters({});
    const allCandidates = Candidate.getAll();
    const allInterviews = Interview.getAll();
    const allScorecards = InterviewScorecard.getAll();

    // Lookup maps
    const jobsMap = {};
    const departmentSet = new Set();
    for (const job of allJobs) {
      jobsMap[job.id] = job;
      if (job.department) departmentSet.add(job.department);
    }

    const candidatesMap = {};
    for (const cand of allCandidates) {
      candidatesMap[cand.id] = cand;
    }

    const applicationsMap = {};
    for (const app of allApplications) {
      applicationsMap[app.id] = app;
    }

    const matchesDepartment = (dept) => {
      if (activeDepartment === 'All') return true;
      return String(dept || '').toLowerCase() === activeDepartment.toLowerCase();
    };

    // Apply optional department filter consistently across dashboard sections
    const filteredJobs = allJobs.filter(job => matchesDepartment(job.department));

    const filteredApplications = allApplications.filter(app => {
      const job = jobsMap[app.job_posting_id];
      return matchesDepartment(job ? job.department : 'General');
    });

    const filteredOffers = allOffers.filter(offer => matchesDepartment(offer.department));

    const filteredInterviews = allInterviews.filter(interview => {
      const app = applicationsMap[interview.application_id];
      const job = jobsMap[interview.job_posting_id] || (app ? jobsMap[app.job_posting_id] : null);
      return matchesDepartment(job ? job.department : interview.department || 'General');
    });

    // 1. Applicants per Role breakdown
    const applicantsPerRole = filteredJobs
      .map(job => {
        const jobApps = filteredApplications.filter(a => a.job_posting_id === job.id);
        const shortlistedCount = jobApps.filter(a => Application.AUTO_REVEAL_STAGES.includes(a.status)).length;
        const appliedScreeningCount = jobApps.filter(a => ['Applied', 'Screening'].includes(a.status)).length;
        const offerCount = jobApps.filter(a => a.status === 'Offer').length;
        const hiredCount = jobApps.filter(a => a.status === 'Hired').length;

        return {
          job_id: job.id,
          title: job.title,
          department: job.department,
          location: job.location || 'Dhaka (Hybrid)',
          job_type: job.job_type || 'Full-time',
          status: job.status,
          deadline: job.deadline || null,
          total_applicants: jobApps.length,
          shortlisted_count: shortlistedCount,
          applied_screening_count: appliedScreeningCount,
          offer_count: offerCount,
          hired_count: hiredCount
        };
      })
      .sort((a, b) => {
        if (a.status === 'Published' && b.status !== 'Published') return -1;
        if (b.status === 'Published' && a.status !== 'Published') return 1;
        if (b.total_applicants !== a.total_applicants) return b.total_applicants - a.total_applicants;
        return a.job_id.localeCompare(b.job_id);
      });

    // 2. Today's Interviews list
    const todaysInterviews = filteredInterviews
      .filter(interview => Interview.getDateString(interview) === todayStr && interview.status !== 'Cancelled')
      .sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')))
      .map(interview => {
        const app = applicationsMap[interview.application_id] || null;
        const job = jobsMap[interview.job_posting_id] || (app ? jobsMap[app.job_posting_id] : null);
        const cand = candidatesMap[interview.candidate_id] || (app ? candidatesMap[app.candidate_id] : null);

        return {
          id: interview.id,
          application_id: interview.application_id || null,
          job_id: job ? job.id : (interview.job_posting_id || null),
          candidate: interview.candidate_name || cand?.full_name || app?.candidate_name || 'Unknown Candidate',
          job: job ? job.title : (interview.job_title || 'Unknown Role'),
          department: job ? job.department : (interview.department || 'General'),
          round_name: interview.round_name || 'Interview Round',
          interview_date: Interview.getDateString(interview),
          time: Interview.getTimeSlot(interview),
          mode: interview.mode || 'Online',
          location_or_link: interview.location_or_link || '',
          panelist: Interview.getPanelistLabel(interview),
          status: interview.status || 'Scheduled'
        };
      });

    // 3. Pending-Action Alerts
    const overdueApplicationAlerts = [];
    for (const app of filteredApplications) {
      if (!['Applied', 'Screening'].includes(app.status)) continue;

      const lastActivityRaw = app.updated_at || app.applied_at;
      const lastActivityDate = new Date(lastActivityRaw);
      if (Number.isNaN(lastActivityDate.getTime())) continue;

      const elapsedMs = now.getTime() - lastActivityDate.getTime();
      if (elapsedMs > OVERDUE_APP_DAYS * MS_PER_DAY) {
        const daysUntouched = Math.floor(elapsedMs / MS_PER_DAY);
        const job = jobsMap[app.job_posting_id] || null;
        const cand = candidatesMap[app.candidate_id] || null;
        const candidateName = cand ? cand.full_name : (app.candidate_name || 'Unknown Candidate');
        const jobTitle = job ? job.title : 'Unknown Role';
        const department = job ? job.department : 'General';

        overdueApplicationAlerts.push({
          id: `ALT-${app.id}`,
          type: 'overdue_applications',
          category_label: 'Overdue Application (>7d)',
          severity: daysUntouched >= 14 ? 'high' : 'medium',
          title: `${candidateName} untouched for ${daysUntouched} days`,
          message: `Application ${app.id} for ${jobTitle} has remained in ${app.status} stage without updates for ${daysUntouched} days.`,
          department,
          reference_id: app.id,
          job_id: app.job_posting_id,
          job_title: jobTitle,
          candidate_name: candidateName,
          status: app.status,
          days_untouched: daysUntouched,
          last_updated: lastActivityRaw,
          action_url: '/blind-screening',
          action_label: 'Review in Blind Screening'
        });
      }
    }

    const pendingScorecardAlerts = [];
    let pendingFeedbackCount = 0;

    for (const interview of filteredInterviews) {
      if (interview.status !== 'Completed') continue;

      const hasFeedback = InterviewScorecard.hasSubmittedFeedback(interview.id, allScorecards);
      if (hasFeedback) continue;

      pendingFeedbackCount++;

      const completedRaw = Interview.getCompletedTimestamp(interview);
      const completedDate = new Date(completedRaw);
      if (Number.isNaN(completedDate.getTime())) continue;

      const elapsedMs = now.getTime() - completedDate.getTime();
      if (elapsedMs > PENDING_SCORECARD_DAYS * MS_PER_DAY) {
        const daysPending = Math.floor(elapsedMs / MS_PER_DAY);
        const app = applicationsMap[interview.application_id] || null;
        const job = jobsMap[interview.job_posting_id] || (app ? jobsMap[app.job_posting_id] : null);
        const cand = candidatesMap[interview.candidate_id] || (app ? candidatesMap[app.candidate_id] : null);
        const candidateName = interview.candidate_name || cand?.full_name || app?.candidate_name || 'Unknown Candidate';
        const jobTitle = job ? job.title : 'Unknown Role';
        const department = job ? job.department : 'General';
        const panelist = Interview.getPanelistLabel(interview);

        pendingScorecardAlerts.push({
          id: `ALT-${interview.id}`,
          type: 'pending_scorecards',
          category_label: 'Pending Scorecard (>2d)',
          severity: daysPending >= 4 ? 'high' : 'medium',
          title: `Missing scorecard for ${candidateName} (${daysPending}d overdue)`,
          message: `Completed interview ${interview.id} (${interview.round_name || 'Panel'}) for ${jobTitle} is missing submitted feedback from ${panelist} for ${daysPending} days.`,
          department,
          reference_id: interview.id,
          application_id: interview.application_id || null,
          job_id: job ? job.id : (interview.job_posting_id || null),
          job_title: jobTitle,
          candidate_name: candidateName,
          panelist,
          status: interview.status,
          days_pending: daysPending,
          completed_at: completedRaw,
          action_url: '/portal',
          action_label: 'Open Candidate Portal'
        });
      }
    }

    const expiringOfferAlerts = [];
    for (const offer of filteredOffers) {
      const daysUntilExpiry = getDaysBetweenDates(todayStr, offer.expiry_date);
      const isApprovedExpiringSoon =
        offer.status === 'Approved' &&
        daysUntilExpiry !== null &&
        daysUntilExpiry >= 0 &&
        daysUntilExpiry <= EXPIRING_OFFER_DAYS;

      const isExpiredUnresponded =
        !offer.responded_at &&
        (offer.status === 'Expired' || (offer.status === 'Approved' && daysUntilExpiry !== null && daysUntilExpiry < 0));

      if (!isApprovedExpiringSoon && !isExpiredUnresponded) continue;

      const isExpired = isExpiredUnresponded;
      const daysPast = daysUntilExpiry !== null && daysUntilExpiry < 0 ? Math.abs(daysUntilExpiry) : 0;
      const severity = isExpired || daysUntilExpiry <= 1 ? 'critical' : 'high';

      let title;
      let message;
      if (isExpired) {
        title = `Offer ${offer.id} for ${offer.candidate_name} expired without response`;
        message = `Offer ${offer.id} (${offer.role}) expired on ${offer.expiry_date}${daysPast > 0 ? ` (${daysPast}d ago)` : ''} with no candidate response recorded.`;
      } else if (daysUntilExpiry === 0) {
        title = `Offer ${offer.id} for ${offer.candidate_name} expires today`;
        message = `Approved offer ${offer.id} (${offer.role}, ${offer.salary}) expires today (${offer.expiry_date}). Follow up before the link closes.`;
      } else {
        title = `Offer ${offer.id} for ${offer.candidate_name} expires in ${daysUntilExpiry} day${daysUntilExpiry === 1 ? '' : 's'}`;
        message = `Approved offer ${offer.id} (${offer.role}, ${offer.salary}) expires on ${offer.expiry_date}.`;
      }

      expiringOfferAlerts.push({
        id: `ALT-${offer.id}`,
        type: 'expiring_offers',
        category_label: isExpired ? 'Expired Offer (Unresponded)' : 'Expiring Offer (≤3d)',
        severity,
        title,
        message,
        department: offer.department || 'General',
        reference_id: offer.id,
        application_id: offer.application_id,
        job_id: offer.job_id,
        job_title: offer.role || offer.job_title,
        candidate_name: offer.candidate_name,
        status: offer.status,
        expiry_date: offer.expiry_date,
        days_until_expiry: daysUntilExpiry,
        is_expired: isExpired,
        action_url: '/offers',
        action_label: 'Manage Offers'
      });
    }

    // Sort alerts within each category by urgency
    overdueApplicationAlerts.sort((a, b) => b.days_untouched - a.days_untouched);
    pendingScorecardAlerts.sort((a, b) => b.days_pending - a.days_pending);
    expiringOfferAlerts.sort((a, b) => (a.days_until_expiry ?? -999) - (b.days_until_expiry ?? -999));

    // Category counts across the selected department (always shown in filter badges)
    const categoryCounts = {
      overdue_applications: overdueApplicationAlerts.length,
      pending_scorecards: pendingScorecardAlerts.length,
      expiring_offers: expiringOfferAlerts.length
    };

    // Apply optional alert_type filter
    const groupedAlerts = {
      overdue_applications:
        activeAlertType === 'All' || activeAlertType === 'overdue_applications' ? overdueApplicationAlerts : [],
      pending_scorecards:
        activeAlertType === 'All' || activeAlertType === 'pending_scorecards' ? pendingScorecardAlerts : [],
      expiring_offers:
        activeAlertType === 'All' || activeAlertType === 'expiring_offers' ? expiringOfferAlerts : []
    };

    const alertItems = [
      ...groupedAlerts.expiring_offers,
      ...groupedAlerts.pending_scorecards,
      ...groupedAlerts.overdue_applications
    ].sort((a, b) => {
      const sevDiff = (SEVERITY_ORDER[a.severity] || 9) - (SEVERITY_ORDER[b.severity] || 9);
      if (sevDiff !== 0) return sevDiff;
      return a.id.localeCompare(b.id);
    });

    const bySeverity = {
      critical: alertItems.filter(a => a.severity === 'critical').length,
      high: alertItems.filter(a => a.severity === 'high').length,
      medium: alertItems.filter(a => a.severity === 'medium').length
    };

    // 4. KPI Summary Counts
    const kpis = {
      active_jobs: filteredJobs.filter(j => j.status === 'Published').length,
      total_applicants: filteredApplications.length,
      shortlisted_count: filteredApplications.filter(a => Application.AUTO_REVEAL_STAGES.includes(a.status)).length,
      todays_interviews_count: todaysInterviews.length,
      pending_feedback_count: pendingFeedbackCount,
      total_alerts: alertItems.length
    };

    return res.status(200).json({
      success: true,
      data: {
        generated_at: now.toISOString(),
        today: todayStr,
        filters: {
          department: activeDepartment,
          alert_type: activeAlertType,
          departments: Array.from(departmentSet).sort()
        },
        kpis,
        applicants_per_role: applicantsPerRole,
        todays_interviews: todaysInterviews,
        alerts: {
          total: alertItems.length,
          counts: categoryCounts,
          by_severity: bySeverity,
          grouped: groupedAlerts,
          items: alertItems
        }
      }
    });
  } catch (error) {
    console.error('Error building recruiter dashboard summary:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error retrieving recruiter dashboard summary'
    });
  }
};
