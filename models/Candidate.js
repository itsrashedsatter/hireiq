const { readCollection, writeCollection } = require('../config/database');

class Candidate {
  static getAll() {
    return readCollection('candidates');
  }

  static normalizeEmail(email) {
    return (email || '').trim().toLowerCase();
  }

  static normalizePhone(phone) {
    return (phone || '').replace(/[^\d]/g, '');
  }

  static findById(id) {
    return this.getAll().find(c => c.id === id) || null;
  }

  static findByEmail(email) {
    const normalized = this.normalizeEmail(email);
    if (!normalized) return null;
    return this.getAll().find(c => this.normalizeEmail(c.email) === normalized) || null;
  }

  static findByPhone(phone) {
    const normalized = this.normalizePhone(phone);
    if (!normalized) return null;
    return this.getAll().find(c => this.normalizePhone(c.phone) === normalized) || null;
  }

  static _generateNextId(candidates) {
    let maxNum = 1000;
    for (const c of candidates) {
      const match = /^CAN-(\d+)$/i.exec(c.id || '');
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
    return `CAN-${maxNum + 1}`;
  }

  static _buildDefaultAvatar(fullName) {
    const parts = (fullName || 'Candidate').trim().split(/\s+/);
    const initials = ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase() || 'CN';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#2563eb"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="34" font-weight="700">${initials}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  static findOrCreate(data) {
    const candidates = this.getAll();
    const normEmail = this.normalizeEmail(data.email);
    const normPhone = this.normalizePhone(data.phone);
    const timestamp = new Date().toISOString();

    const parsedSkills = Array.isArray(data.skills)
      ? data.skills.map(s => String(s).trim()).filter(Boolean)
      : typeof data.skills === 'string'
        ? data.skills.split(',').map(s => s.trim()).filter(Boolean)
        : [];

    const existingIndex = candidates.findIndex(
      c =>
        (normEmail && this.normalizeEmail(c.email) === normEmail) ||
        (normPhone && this.normalizePhone(c.phone) === normPhone)
    );

    if (existingIndex !== -1) {
      const existing = candidates[existingIndex];
      const updated = {
        ...existing,
        full_name: data.full_name ? data.full_name.trim() : existing.full_name,
        email: normEmail || existing.email,
        phone: data.phone ? data.phone.trim() : existing.phone,
        gender: data.gender ? data.gender.trim() : existing.gender,
        age: data.age !== undefined && data.age !== '' && data.age !== null ? Number(data.age) : existing.age,
        photo_url: data.photo_url ? data.photo_url.trim() : existing.photo_url,
        education: data.education ? data.education.trim() : existing.education,
        experience_years:
          data.experience_years !== undefined && data.experience_years !== ''
            ? Number(data.experience_years)
            : existing.experience_years,
        skills: parsedSkills.length > 0 ? parsedSkills : existing.skills,
        updated_at: timestamp
      };
      candidates[existingIndex] = updated;
      writeCollection('candidates', candidates);
      return updated;
    }

    const fullName = (data.full_name || '').trim();
    const newCandidate = {
      id: this._generateNextId(candidates),
      full_name: fullName,
      email: normEmail,
      phone: (data.phone || '').trim(),
      gender: (data.gender || 'Not Specified').trim(),
      age: data.age !== undefined && data.age !== '' && data.age !== null ? Number(data.age) : null,
      photo_url: (data.photo_url || '').trim() || this._buildDefaultAvatar(fullName),
      education: (data.education || 'Not Specified').trim(),
      experience_years:
        data.experience_years !== undefined && data.experience_years !== ''
          ? Number(data.experience_years)
          : 0,
      skills: parsedSkills,
      created_at: timestamp,
      updated_at: timestamp
    };

    candidates.push(newCandidate);
    writeCollection('candidates', candidates);
    return newCandidate;
  }
}

module.exports = Candidate;
