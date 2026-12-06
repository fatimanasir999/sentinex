const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../db');
const asyncHandler = require('../lib/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('ADMIN')); // everything here is admin-only

const ROLES = ['ADMIN', 'SUPERVISOR', 'VIEWER'];
const EMAIL = /^\S+@\S+\.\S+$/;
const out = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, cardId: u.cardId });
const bad = (res, msg, status = 400) => res.status(status).json({ error: msg });

/* GET /api/users */
router.get('/', asyncHandler(async (req, res) => {
  res.json((await prisma.user.findMany({ orderBy: { id: 'asc' } })).map(out));
}));

/* POST /api/users  { name, email, password, role, cardId? } */
router.post('/', asyncHandler(async (req, res) => {
  const { name, email, password, role = 'VIEWER', cardId } = req.body || {};
  if (!name || !String(name).trim()) return bad(res, 'Name is required');
  if (!EMAIL.test(String(email || '').trim())) return bad(res, 'Enter a valid email');
  if (!password || String(password).length < 8) return bad(res, 'Password must be at least 8 characters');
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

/* PATCH /api/users/:id  { name?, email?, role?, cardId?, password? } */
router.patch('/:id', asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { name, email, role, cardId, password } = req.body || {};
  const data = {};
  if (name !== undefined) { if (!String(name).trim()) return bad(res, 'Name is required'); data.name = String(name).trim(); }
  if (email !== undefined) { if (!EMAIL.test(String(email).trim())) return bad(res, 'Enter a valid email'); data.email = String(email).trim().toLowerCase(); }
  if (role !== undefined) {
    if (!ROLES.includes(role)) return bad(res, 'Invalid role');
    if (id === req.user.id && role !== 'ADMIN') return bad(res, "You can't remove your own admin role");
    data.role = role;
  }
  if (cardId !== undefined) data.cardId = cardId && String(cardId).trim() ? String(cardId).trim() : null;
  if (password) {
    if (String(password).length < 8) return bad(res, 'Password must be at least 8 characters');
    data.passwordHash = await bcrypt.hash(String(password), 10);
  }
  try {
    res.json(out(await prisma.user.update({ where: { id }, data })));
  } catch (e) {
    if (e.code === 'P2025') return bad(res, 'User not found', 404);
    if (e.code === 'P2002') return bad(res, 'That email or card ID is already used', 409);
    throw e;
  }
}));

/* DELETE /api/users/:id */
router.delete('/:id', asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (id === req.user.id) return bad(res, "You can't delete your own account");
  try {
    await prisma.user.delete({ where: { id } });
    res.json({ ok: true });
  } catch (e) {
    if (e.code === 'P2025') return bad(res, 'User not found', 404);
    throw e;
  }
}));

module.exports = router;
