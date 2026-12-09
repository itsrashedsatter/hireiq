/**
 * Resolves who is making the request and puts it on req.actor, so models
 * can record who did what in the candidate timeline (F14).
 *
 * HireIQ has no login yet, so every request acts as a generic recruiter.
 * F16 (Team Collaboration) replaces this with the demo team users.
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
module.exports = function currentUser(req, res, next) {
  req.actor = { id: null, name: 'Recruiter' };
  next();
};
