/**
 * F16: Hiring Team Collaboration & Internal Notes
 * Routes: /api/users, /api/candidates/:candidateId/notes, /api/notes,
 *         /api/notifications
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const express = require('express');
const { requireUser } = require('../middleware/currentUser');
const c = require('../controllers/collaborationController');

const users = express.Router();
users.get('/', c.listUsers);
users.get('/me', c.me);

// Mounted at /api/candidates/:candidateId/notes
const candidateNotes = express.Router({ mergeParams: true });
candidateNotes.use(requireUser);
candidateNotes.get('/', c.listNotes);
candidateNotes.post('/', c.createNote);

const notes = express.Router();
notes.use(requireUser);
notes.get('/counts', c.noteCounts);
notes.put('/:id', c.updateNote);
notes.delete('/:id', c.deleteNote);
notes.patch('/:id/pin', c.pinNote);

const notifications = express.Router();
notifications.use(requireUser);
notifications.get('/', c.listNotifications);
notifications.post('/read', c.markNotificationsRead);

module.exports = { users, candidateNotes, notes, notifications };
