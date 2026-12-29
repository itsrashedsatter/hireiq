const { readCollection } = require('../config/database');

const STAGE_ORDER = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired'];

function daysBetween(startStr, endStr) {
  if (!startStr || !endStr) return null;
  const start = new Date(startStr);
  const end = new Date(endStr);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const diff = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(0, Number(diff.toFixed(1)));
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

class RecruitmentAnalytics {
  static getReport({ start_date, end_date, department } = {}) {
    const postings = readCollection('job_postings');
    const requisitions = readCollection('requisitions');
    const applications = readCollection('recruitment_applications');

    const inDateRange = (dateStr) => {
      if (!dateStr) return true;
      const d = String(dateStr).slice(0, 10);
      if (start_date && d < start_date) return false;
      if (end_date && d > end_date) return false;
      return true;
    };

    const matchesDept = (deptVal) => {
      if (!department || department === 'All') return true;
      return (deptVal || '').toLowerCase() === department.toLowerCase();
    };

    const filteredPostings = postings.filter(p => matchesDept(p.department));
    const filteredReqs = requisitions.filter(r => matchesDept(r.department));
    const filteredApps = applications.filter(a => matchesDept(a.department) && inDateRange(a.applied_at));

    // 1. Stage Funnel & Pass Rates
    const stageCounts = {
      Applied: filteredApps.length,
      Screening: 0,
      Interview: 0,
      Offer: 0,
      Hired: 0,
      Rejected: 0
    };

    for (const app of filteredApps) {
      if (app.stage === 'Rejected') stageCounts.Rejected += 1;
      if (app.screened_at || ['Screening', 'Interview', 'Offer', 'Hired'].includes(app.stage)) {
        stageCounts.Screening += 1;
      }
      if (app.interviewed_at || ['Interview', 'Offer', 'Hired'].includes(app.stage)) {
        stageCounts.Interview += 1;
      }
      if (app.offered_at || ['Offer', 'Hired'].includes(app.stage)) {
        stageCounts.Offer += 1;
      }
      if (app.hired_at || app.stage === 'Hired') {
        stageCounts.Hired += 1;
      }
    }

    const funnel = STAGE_ORDER.map((stage, idx) => {
      const count = stageCounts[stage];
      const prevCount = idx === 0 ? count : stageCounts[STAGE_ORDER[idx - 1]];
      const stepPassRate = idx === 0
        ? (count > 0 ? 100 : 0)
        : (prevCount > 0 ? Number(((count / prevCount) * 100).toFixed(1)) : 0);
      const overallRate = stageCounts.Applied > 0
        ? Number(((count / stageCounts.Applied) * 100).toFixed(1))
        : 0;

      return {
        stage,
        count,
        step_pass_rate: stepPassRate,
        overall_rate: overallRate
      };
    });

    // 2. Time-to-Hire per Role
    const roleMap = {};
    for (const p of filteredPostings) {
      roleMap[p.id] = {
        job_posting_id: p.id,
        title: p.title,
        department: p.department,
        status: p.status,
        applications: 0,
        hires: 0,
        hire_durations: []
      };
    }

    for (const app of filteredApps) {
      if (!roleMap[app.job_posting_id]) {
        roleMap[app.job_posting_id] = {
          job_posting_id: app.job_posting_id,
          title: app.job_title || app.job_posting_id,
          department: app.department || 'General',
          status: 'Active',
          applications: 0,
          hires: 0,
          hire_durations: []
        };
      }
      const roleEntry = roleMap[app.job_posting_id];
      roleEntry.applications += 1;
      if (app.stage === 'Hired' && app.hired_at) {
        roleEntry.hires += 1;
        const d = daysBetween(app.applied_at, app.hired_at);
        if (d !== null) roleEntry.hire_durations.push(d);
      }
    }

    const timeToHireByRole = Object.values(roleMap)
      .filter(r => r.applications > 0 || r.hires > 0)
      .map(r => {
        const durations = r.hire_durations;
        const avgDays = durations.length > 0
          ? Number((durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1))
          : null;
        const minDays = durations.length > 0 ? Math.min(...durations) : null;
        const maxDays = durations.length > 0 ? Math.max(...durations) : null;

        return {
          job_posting_id: r.job_posting_id,
          title: r.title,
          department: r.department,
          status: r.status,
          applications: r.applications,
          hires: r.hires,
          avg_days: avgDays,
          min_days: minDays,
          max_days: maxDays
        };
      })
      .sort((a, b) => (b.hires - a.hires) || (b.applications - a.applications));

    const allDurations = [];
    for (const app of filteredApps) {
      if (app.stage === 'Hired' && app.hired_at) {
        const d = daysBetween(app.applied_at, app.hired_at);
        if (d !== null) allDurations.push(d);
      }
    }
    const overallAvgTimeToHire = allDurations.length > 0
      ? Number((allDurations.reduce((a, b) => a + b, 0) / allDurations.length).toFixed(1))
      : 0;

    // 3. Department-wise Progress
    const deptMap = {};
    const ensureDept = (deptName) => {
      const key = (deptName || 'General').trim() || 'General';
      if (!deptMap[key]) {
        deptMap[key] = {
          department: key,
          approved_requisitions: 0,
          target_headcount: 0,
          job_postings: 0,
          applications: 0,
          interviewed: 0,
          hires: 0,
          durations: []
        };
      }
      return deptMap[key];
    };

    for (const r of filteredReqs) {
      if (r.status === 'Approved') {
        const d = ensureDept(r.department);
        d.approved_requisitions += 1;
        d.target_headcount += Number(r.headcount) || 1;
      }
    }

    for (const p of filteredPostings) {
      ensureDept(p.department).job_postings += 1;
    }

    for (const app of filteredApps) {
      const d = ensureDept(app.department);
      d.applications += 1;
      if (app.interviewed_at || ['Interview', 'Offer', 'Hired'].includes(app.stage)) {
        d.interviewed += 1;
      }
      if (app.stage === 'Hired') {
        d.hires += 1;
        const dur = daysBetween(app.applied_at, app.hired_at);
        if (dur !== null) d.durations.push(dur);
      }
    }

    const departmentProgress = Object.values(deptMap).map(d => {
      const avgDays = d.durations.length > 0
        ? Number((d.durations.reduce((a, b) => a + b, 0) / d.durations.length).toFixed(1))
        : null;
      const fillRate = d.target_headcount > 0
        ? Number(Math.min(100, (d.hires / d.target_headcount) * 100).toFixed(1))
        : 0;

      return {
        department: d.department,
        approved_requisitions: d.approved_requisitions,
        target_headcount: d.target_headcount,
        job_postings: d.job_postings,
        applications: d.applications,
        interviewed: d.interviewed,
        hires: d.hires,
        fill_rate: fillRate,
        avg_time_to_hire: avgDays
      };
    }).sort((a, b) => b.applications - a.applications);

    const overallYieldRate = stageCounts.Applied > 0
      ? Number(((stageCounts.Hired / stageCounts.Applied) * 100).toFixed(1))
      : 0;

    return {
      summary: {
        total_applications: stageCounts.Applied,
        total_hires: stageCounts.Hired,
        rejected_count: stageCounts.Rejected,
        avg_time_to_hire: overallAvgTimeToHire,
        funnel_yield_rate: overallYieldRate,
        approved_requisitions: filteredReqs.filter(r => r.status === 'Approved').length,
        total_postings: filteredPostings.length
      },
      funnel,
      time_to_hire_by_role: timeToHireByRole,
      department_progress: departmentProgress
    };
  }

  static exportCsv(filters = {}) {
    const report = this.getReport(filters);
    const lines = [];

    lines.push('SECTION: SUMMARY KPIs');
    lines.push('Metric,Value');
    lines.push(`Total Applications,${report.summary.total_applications}`);
    lines.push(`Total Hires,${report.summary.total_hires}`);
    lines.push(`Average Time to Hire (Days),${report.summary.avg_time_to_hire}`);
    lines.push(`Overall Funnel Yield Rate (%),${report.summary.funnel_yield_rate}`);
    lines.push('');

    lines.push('SECTION: STAGE FUNNEL & PASS RATES');
    lines.push('Stage,Candidates Count,Step Pass Rate (%),Overall Funnel (%)');
    for (const f of report.funnel) {
      lines.push(`${escapeCsvCell(f.stage)},${f.count},${f.step_pass_rate},${f.overall_rate}`);
    }
    lines.push('');

    lines.push('SECTION: TIME-TO-HIRE BY ROLE');
    lines.push('Job ID,Role Title,Department,Applications,Hires,Avg Days,Min Days,Max Days');
    for (const r of report.time_to_hire_by_role) {
      lines.push([
        escapeCsvCell(r.job_posting_id),
        escapeCsvCell(r.title),
        escapeCsvCell(r.department),
        r.applications,
        r.hires,
        r.avg_days !== null ? r.avg_days : 'N/A',
        r.min_days !== null ? r.min_days : 'N/A',
        r.max_days !== null ? r.max_days : 'N/A'
      ].join(','));
    }
    lines.push('');

    lines.push('SECTION: DEPARTMENT PROGRESS');
    lines.push('Department,Approved Requisitions,Target Headcount,Postings,Applications,Interviewed,Hires,Fill Rate (%),Avg Time to Hire (Days)');
    for (const d of report.department_progress) {
      lines.push([
        escapeCsvCell(d.department),
        d.approved_requisitions,
        d.target_headcount,
        d.job_postings,
        d.applications,
        d.interviewed,
        d.hires,
        d.fill_rate,
        d.avg_time_to_hire !== null ? d.avg_time_to_hire : 'N/A'
      ].join(','));
    }

    return lines.join('\n');
  }
}

module.exports = RecruitmentAnalytics;
