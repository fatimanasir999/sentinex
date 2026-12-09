const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../db');
const asyncHandler = require('../lib/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { userOut } = require('../lib/mappers');

const router = express.Router();
const sign = (user) => jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '12h' });

const MAX_FAILED = 5;                 // wrong passwords in a row before the account is locked
const LOCK_MS = 15 * 60 * 1000;       // how long it stays locked
const LOCKED = 'Too many attempts, try again later';

/* POST /api/auth/login  { email, password } */
router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
  const user = await prisma.user.findUnique({ where: { email: String(email).trim().toLowerCase() } });
  if (!user) return res.status(401).json({ error: 'Wrong email or password' });

  // Locked: refuse without even checking the password
  if (user.lockedUntil && user.lockedUntil > new Date()) return res.status(429).json({ error: LOCKED });

  if (!(await bcrypt.compare(String(password), user.passwordHash))) {
    // a lock that has run out starts a fresh count
    const failed = (user.lockedUntil ? 0 : user.failedLogins) + 1;
    const lock = failed >= MAX_FAILED;
    await prisma.user.update({
      where: { id: user.id },
      data: lock ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } : { failedLogins: failed, lockedUntil: null }
    });
    if (lock) return res.status(429).json({ error: LOCKED });
    return res.status(401).json({ error: 'Wrong email or password' });
  }

  if (!user.active) return res.status(403).json({ error: 'This account has been deactivated. Ask your admin to reactivate it.' });

  if (user.failedLogins || user.lockedUntil) {
    await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  }
  res.json({ token: sign(user), user: userOut(user) });
}));

/* POST /api/auth/card  { cardId }  — "Scan login card".
   Switched off for this phase because it signs in without a password.
   To bring it back set CARD_LOGIN_ENABLED=true here and NEXT_PUBLIC_CARD_LOGIN=true in the frontend. */
router.post('/card', asyncHandler(async (req, res) => {
  if (process.env.CARD_LOGIN_ENABLED !== 'true') return res.status(403).json({ error: 'Login card sign-in is turned off' });
  const { cardId } = req.body || {};
  const user = cardId ? await prisma.user.findUnique({ where: { cardId: String(cardId) } }) : null;
  if (!user) return res.status(401).json({ error: 'Login card not recognised' });
  if (!user.active) return res.status(403).json({ error: 'This account has been deactivated. Ask your admin to reactivate it.' });
  res.json({ token: sign(user), user: userOut(user) });
}));

/* GET /api/auth/me */
router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user || !user.active) return res.status(401).json({ error: 'Account no longer exists or has been deactivated' });
  res.json({ user: userOut(user) });
}));

module.exports = router;
