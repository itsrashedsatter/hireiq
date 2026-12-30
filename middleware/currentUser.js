/**
 * Resolves who is making the request.
 *
 *  - req.user  : the hiring team member chosen in the UI (F16), sent in the
 *                X-User-Id header, or null when none is chosen.
 *  - req.actor : who to record in candidate history (F14). Falls back to a
 *                generic recruiter so older clients keep working.
 *
 * HireIQ has no login yet; this header is a demo stand-in that a real
 * sign-in can replace later without changing controllers or models.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const User = require('../models/User');

function currentUser(req, res, next) {
  const id = req.get('X-User-Id');
  const user = id ? User.findById(id) : null;
  req.user = user ? User.toPublic(user) : null;
  req.actor = req.user ? { id: req.user.id, name: req.user.name } : { id: null, name: 'Recruiter' };
  next();
}

/** For internal-only data (notes, notifications): a team member is required. */
function requireUser(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Choose a team member first (X-User-Id header). Internal notes are only visible to the hiring team.' });
  }
  next();
}

module.exports = currentUser;
module.exports.requireUser = requireUser;
