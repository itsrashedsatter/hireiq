const { readCollection, writeCollection } = require('../config/database');

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

class SourceCost {
  static getAll() {
    return readCollection('source_costs');
  }

  static getById(id) {
    return this.getAll().find(c => c.id === id) || null;
  }

  static _generateNextId(costs) {
    let maxNum = 100;
    for (const c of costs) {
      const m = /^CST-(\d+)$/i.exec(c.id || '');
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return `CST-${maxNum + 1}`;
  }

  static create(data) {
    const costs = this.getAll();
    const newId = this._generateNextId(costs);
    const amount = Number(data.amount);

    const record = {
      id: newId,
      job_posting_id: data.job_posting_id ? String(data.job_posting_id).trim() : null,
      source: String(data.source).trim(),
      amount: Number.isFinite(amount) && amount >= 0 ? Number(amount.toFixed(2)) : 0,
      spend_date: data.spend_date || new Date().toISOString().split('T')[0],
      notes: (data.notes || '').trim(),
      created_at: new Date().toISOString()
    };

    costs.push(record);
    writeCollection('source_costs', costs);
    return record;
  }

  static update(id, data) {
    const costs = this.getAll();
    const index = costs.findIndex(c => c.id === id);
    if (index === -1) return null;

    const current = costs[index];
    const parsedAmount = data.amount !== undefined ? Number(data.amount) : current.amount;
    if (data.amount !== undefined && (!Number.isFinite(parsedAmount) || parsedAmount < 0)) {
      throw new Error('Spend amount must be a non-negative number');
    }

    const updated = {
      ...current,
      job_posting_id: data.job_posting_id !== undefined ? (data.job_posting_id || null) : current.job_posting_id,
      source: data.source !== undefined ? String(data.source).trim() : current.source,
      amount: Number(parsedAmount.toFixed(2)),
      spend_date: data.spend_date !== undefined ? data.spend_date : current.spend_date,
      notes: data.notes !== undefined ? String(data.notes).trim() : current.notes,
      updated_at: new Date().toISOString()
    };

    costs[index] = updated;
    writeCollection('source_costs', costs);
    return updated;
  }

  static delete(id) {
    let costs = this.getAll();
    const initialLen = costs.length;
    costs = costs.filter(c => c.id !== id);
    if (costs.length === initialLen) return false;
    writeCollection('source_costs', costs);
    return true;
  }

  static getSourceReport({ start_date, end_date, department } = {}) {
    const postings = readCollection('job_postings');
    const applications = readCollection('recruitment_applications');
    const costs = this.getAll();

    const postingMap = {};
    for (const p of postings) {
      postingMap[p.id] = p;
    }

    const inDateRange = (dateStr) => {
      if (!dateStr) return true;
      const d = String(dateStr).slice(0, 10);
      if (start_date && d < start_date) return false;
      if (end_date && d > end_date) return false;
      return true;
    };

    const matchesDept = (deptValue, jobId) => {
      if (!department || department === 'All') return true;
      const resolved = deptValue || (postingMap[jobId] && postingMap[jobId].department) || '';
      return resolved.toLowerCase() === department.toLowerCase();
    };

    const sourceStats = {};
    const ensureSource = (srcName) => {
      const key = (srcName || 'Direct').trim() || 'Direct';
      if (!sourceStats[key]) {
        sourceStats[key] = {
          source: key,
          postings_set: new Set(),
          applications: 0,
          hires: 0,
          total_spend: 0
        };
      }
      return sourceStats[key];
    };

    for (const p of postings) {
      if (!matchesDept(p.department, p.id)) continue;
      if (p.source) {
        const entry = ensureSource(p.source);
        entry.postings_set.add(p.id);
      }
    }

    const filteredApps = applications.filter(app => {
      return matchesDept(app.department, app.job_posting_id) && inDateRange(app.applied_at);
    });

    for (const app of filteredApps) {
      const entry = ensureSource(app.source);
      entry.applications += 1;
      if (app.job_posting_id) {
        entry.postings_set.add(app.job_posting_id);
      }
      if (app.stage === 'Hired') {
        entry.hires += 1;
      }
    }

    const filteredCosts = costs.filter(c => {
      const job = c.job_posting_id ? postingMap[c.job_posting_id] : null;
      const deptOk = !department || department === 'All' || (job && job.department && job.department.toLowerCase() === department.toLowerCase());
      return deptOk && inDateRange(c.spend_date);
    });

    for (const cost of filteredCosts) {
      const entry = ensureSource(cost.source);
      entry.total_spend += Number(cost.amount) || 0;
    }

    const sources = Object.values(sourceStats).map(item => {
      const conversionRate = item.applications > 0
        ? Number(((item.hires / item.applications) * 100).toFixed(1))
        : 0;
      const totalSpend = Number(item.total_spend.toFixed(2));
      const costPerHire = item.hires > 0
        ? Number((totalSpend / item.hires).toFixed(2))
        : null;

      return {
        source: item.source,
        postings_count: item.postings_set.size,
        applications: item.applications,
        hires: item.hires,
        conversion_rate: conversionRate,
        total_spend: totalSpend,
        cost_per_hire: costPerHire
      };
    });

    // Sort by hires descending, then applications descending
    sources.sort((a, b) => {
      if (b.hires !== a.hires) return b.hires - a.hires;
      return b.applications - a.applications;
    });

    const totalApplications = sources.reduce((sum, s) => sum + s.applications, 0);
    const totalHires = sources.reduce((sum, s) => sum + s.hires, 0);
    const totalSpend = Number(sources.reduce((sum, s) => sum + s.total_spend, 0).toFixed(2));
    const overallConversionRate = totalApplications > 0
      ? Number(((totalHires / totalApplications) * 100).toFixed(1))
      : 0;
    const overallCostPerHire = totalHires > 0
      ? Number((totalSpend / totalHires).toFixed(2))
      : null;

    // Identify lowest cost-per-hire source with at least 1 hire
    const hiredSources = sources.filter(s => s.hires > 0 && s.cost_per_hire !== null);
    let bestValueSource = null;
    if (hiredSources.length > 0) {
      bestValueSource = [...hiredSources].sort((a, b) => a.cost_per_hire - b.cost_per_hire)[0].source;
    }

    const enrichedCosts = filteredCosts
      .map(c => ({
        ...c,
        job_title: postingMap[c.job_posting_id] ? postingMap[c.job_posting_id].title : 'General Campaign',
        department: postingMap[c.job_posting_id] ? postingMap[c.job_posting_id].department : 'All'
      }))
      .sort((a, b) => String(b.spend_date || '').localeCompare(String(a.spend_date || '')));

    return {
      summary: {
        total_sources: sources.length,
        total_applications: totalApplications,
        total_hires: totalHires,
        total_spend: totalSpend,
        overall_conversion_rate: overallConversionRate,
        overall_cost_per_hire: overallCostPerHire,
        best_value_source: bestValueSource
      },
      sources,
      spend_entries: enrichedCosts
    };
  }

  static exportCsv(filters = {}) {
    const report = this.getSourceReport(filters);
    const headers = [
      'Source',
      'Job Postings',
      'Applications',
      'Hires',
      'Conversion Rate (%)',
      'Total Spend ($)',
      'Cost Per Hire ($)'
    ];
    const rows = report.sources.map(s => [
      escapeCsvCell(s.source),
      s.postings_count,
      s.applications,
      s.hires,
      s.conversion_rate,
      s.total_spend.toFixed(2),
      s.cost_per_hire !== null ? s.cost_per_hire.toFixed(2) : 'N/A'
    ].join(','));

    return [headers.join(','), ...rows].join('\n');
  }
}

module.exports = SourceCost;
