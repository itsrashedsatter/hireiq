/**
 * F16: Hiring Team Collaboration & Internal Notes
 * Controller: team members, candidate notes, @mentions and notifications.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const User = require('../models/User');
const Note = require('../models/Note');
const Notification = require('../models/Notification');
const Candidate = require('../models/Candidate');
const Application = require('../models/Application');

function handleError(res, error, what) {
  if (error instanceof Note.NoteError) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  console.error(`Error ${what}:`, error);
  return res.status(500).json({ success: false, message: `Server error ${what}` });
}

/* ---------------- Users ---------------- */

// GET /api/users
exports.listUsers = async (req, res) => {
  try {
    const users = User.getAll().map(User.toPublic);
    return res.status(200).json({ success: true, count: users.length, data: users });
  } catch (error) {
    return handleError(res, error, 'listing team members');
  }
};

// GET /api/users/me
exports.me = async (req, res) => {
  if (!req.user) return res.status(200).json({ success: true, data: null });
  const { unread } = Notification.getForUser(req.user.id);
  return res.status(200).json({ success: true, data: { ...req.user, unread_notifications: unread } });
};

/* ---------------- Notes ---------------- */

function findCandidate(req, res) {
  const candidate = Candidate.getById(req.params.candidateId);
  if (!candidate) {
    res.status(404).json({ success: false, message: 'Candidate not found' });
    return null;
  }
  return candidate;
}

// GET /api/candidates/:candidateId/notes?application_id=
exports.listNotes = async (req, res) => {
  try {
    if (!findCandidate(req, res)) return;
    const result = Note.getThreads(req.params.candidateId, req.user.id, { application_id: req.query.application_id });
    return res.status(200).json({ success: true, count: result.threads.length, counts: result.counts, data: result.threads });
  } catch (error) {
    return handleError(res, error, 'listing notes');
  }
};

// POST /api/candidates/:candidateId/notes   { body, visibility?, application_id?, parent_id? }
exports.createNote = async (req, res) => {
  try {
    const candidate = findCandidate(req, res);
    if (!candidate) return;
    const { body, visibility, application_id, parent_id } = req.body;
    if (application_id) {
      const app = Application.findById(application_id);
      if (!app || app.candidate_id !== candidate.id) {
        return res.status(400).json({ success: false, message: 'That application does not belong to this candidate' });
      }
    }
    const { note, unknown_mentions } = Note.create({
      candidate_id: candidate.id,
      author: User.findById(req.user.id),
      body,
      visibility: visibility || 'team',
      application_id,
      parent_id
    });
    return res.status(201).json({
      success: true,
      message: parent_id ? 'Reply posted' : (note.visibility === 'private' ? 'Private note saved' : 'Note posted'),
      unknown_mentions,
      data: note
    });
  } catch (error) {
    return handleError(res, error, 'posting note');
  }
};

// PUT /api/notes/:id   { body }
exports.updateNote = async (req, res) => {
  try {
    const { note, unknown_mentions } = Note.update(req.params.id, User.findById(req.user.id), { body: req.body.body });
    return res.status(200).json({ success: true, message: 'Note updated', unknown_mentions, data: note });
  } catch (error) {
    return handleError(res, error, 'updating note');
  }
};

// DELETE /api/notes/:id
exports.deleteNote = async (req, res) => {
  try {
    const { soft } = Note.remove(req.params.id, User.findById(req.user.id));
    return res.status(200).json({ success: true, message: soft ? 'Note deleted (replies kept)' : 'Note deleted' });
  } catch (error) {
    return handleError(res, error, 'deleting note');
  }
};

// PATCH /api/notes/:id/pin   { pinned }
exports.pinNote = async (req, res) => {
  try {
    if (typeof req.body.pinned !== 'boolean') {
      return res.status(400).json({ success: false, message: 'pinned must be true or false' });
    }
    const note = Note.setPinned(req.params.id, User.findById(req.user.id), req.body.pinned);
    return res.status(200).json({ success: true, message: note.pinned ? 'Note pinned' : 'Note unpinned', data: note });
  } catch (error) {
    return handleError(res, error, 'pinning note');
  }
};

// GET /api/notes/counts  -> { CAN-1001: 3, ... } visible to the current user
exports.noteCounts = async (req, res) => {
  try {
    return res.status(200).json({ success: true, data: Note.countsByCandidate(req.user.id) });
  } catch (error) {
    return handleError(res, error, 'counting notes');
  }
};

/* ---------------- Notifications ---------------- */

// GET /api/notifications?unread=true
exports.listNotifications = async (req, res) => {
  try {
    const { items, unread } = Notification.getForUser(req.user.id, { unreadOnly: req.query.unread === 'true' });
    const data = items.map(n => {
      const candidate = Candidate.getById(n.candidate_id);
      return { ...n, candidate_name: candidate ? candidate.full_name : null };
    });
    return res.status(200).json({ success: true, unread, count: data.length, data });
  } catch (error) {
    return handleError(res, error, 'listing notifications');
  }
};

// POST /api/notifications/read   { ids?: [...] }  (no ids = mark all read)
exports.markNotificationsRead = async (req, res) => {
  try {
    const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
    const changed = Notification.markRead(req.user.id, ids);
    const { unread } = Notification.getForUser(req.user.id);
    return res.status(200).json({ success: true, message: `${changed} notification${changed === 1 ? '' : 's'} marked as read`, unread });
  } catch (error) {
    return handleError(res, error, 'updating notifications');
  }
};
