const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../db');
const asyncHandler = require('../lib/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { checkName, checkEmail, checkPassword } = require('../lib/validate');

const router = express.Router();
router.use(requireAuth, requireRole('ADMIN')); // everything here is admin-only

const ROLES = ['ADMIN', 'SUPERVISOR', 'VIEWER'];
const out = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, cardId: u.cardId, active: u.active });
const bad = (res, msg, status = 400) => res.status(status).json({ error: msg });

/* GET /api/users */
router.get('/', asyncHandler(async (req, res) => {
  res.json((await prisma.user.findMany({ orderBy: { id: 'asc' } })).map(out));
}));

/* POST /api/users  { name, email, password, role, cardId? } */
router.post('/', asyncHandler(async (req, res) => {
  const { name, email, password, role = 'VIEWER', cardId } = req.body || {};
  const problem = checkName(name) || checkEmail(email) || checkPassword(password, email);
  if (problem) return bad(res, problem);
  if (!ROLES.includes(role)) return bad(res, 'Invalid role');
  try {
    const u = await prisma.user.create({
      data: {
        name: String(name).trim(), email: String(email).trim().toLowerCase(), role,
        passwordHash: await bcrypt.hash(String(password), 10),
        cardId: cardId && String(cardId).trim() ? String(cardId).trim() : null
      }
    });
    res.status(201).json(out(u));
  } catch (e) {
    if (e.code === 'P2002') return bad(res, 'That email or card ID is already used', 409);
    throw e;
  }
}));

/* PATCH /api/users/:id  { name?, email?, role?, cardId?, password?, active? }
   Users are never deleted (UC-08): active=false deactivates the account, active=true reactivates it. */
router.patch('/:id', asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { name, email, role, cardId, password, active } = req.body || {};
  const data = {};
  if (name !== undefined) { const e = checkName(name); if (e) return bad(res, e); data.name = String(name).trim(); }
  if (email !== undefined) { const e = checkEmail(email); if (e) return bad(res, e); data.email = String(email).trim().toLowerCase(); }
  if (role !== undefined) {
    if (!ROLES.includes(role)) return bad(res, 'Invalid role');
    if (id === req.user.id && role !== 'ADMIN') return bad(res, "You can't remove your own admin role");
    data.role = role;
  }
  if (active !== undefined) {
    if (typeof active !== 'boolean') return bad(res, 'Invalid value for active');
    if (id === req.user.id && !active) return bad(res, "You can't deactivate your own account");
    data.active = active;
  }
  if (cardId !== undefined) data.cardId = cardId && String(cardId).trim() ? String(cardId).trim() : null;
  if (password) {
    // compare with the new email if it is being changed, otherwise with the stored one
    const current = data.email || (await prisma.user.findUnique({ where: { id }, select: { email: true } }))?.email;
    const e = checkPassword(password, current);
    if (e) return bad(res, e);
    data.passwordHash = await bcrypt.hash(String(password), 10);
    data.failedLogins = 0;      // a new password from the admin also unlocks the account
    data.lockedUntil = null;
  }
  try {
    res.json(out(await prisma.user.update({ where: { id }, data })));
  } catch (e) {
    if (e.code === 'P2025') return bad(res, 'User not found', 404);
    if (e.code === 'P2002') return bad(res, 'That email or card ID is already used', 409);
    throw e;
  }
}));

module.exports = router;
