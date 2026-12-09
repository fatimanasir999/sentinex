const jwt = require('jsonwebtoken');
const prisma = require('../db');

/* Requires "Authorization: Bearer <token>". Puts { id, role } on req.user.
   Also checks the account still exists and is active, so deactivating a user signs them out straight away. */
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Not signed in' });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Session expired, please sign in again' });
  }
  try {
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, role: true, active: true } });
    if (!user || !user.active) return res.status(401).json({ error: 'Your account has been deactivated' });
    req.user = { id: user.id, role: user.role };
    next();
  } catch (e) {
    next(e);
  }
}

/* Allow only the listed roles (use after requireAuth). */
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'You do not have permission to do this' });

module.exports = { requireAuth, requireRole };
