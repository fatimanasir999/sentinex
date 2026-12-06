const express = require('express');
const prisma = require('../db');
const asyncHandler = require('../lib/asyncHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { cameraOut } = require('../lib/mappers');

const router = express.Router();
router.use(requireAuth);

const PPE = ['helmet', 'vest', 'gloves', 'goggles', 'shoes'];
const STATUS = ['online', 'idle', 'offline'];
const bad = (res, msg, status = 400) => res.status(status).json({ error: msg });

/* Read and validate the fields; returns { data } or { error }. */
function parse(body, partial) {
  const data = {};
  const { name, zone, status, required } = body || {};
  if (name !== undefined || !partial) {
    if (!name || !String(name).trim()) return { error: 'Camera name is required' };
    data.name = String(name).trim();
  }
  if (zone !== undefined || !partial) {
    if (!zone || !String(zone).trim()) return { error: 'Zone is required' };
    data.zone = String(zone).trim();
  }
  if (status !== undefined) {
    if (!STATUS.includes(status)) return { error: 'Invalid status' };
    data.status = status;
  }
  if (required !== undefined) {
    if (!Array.isArray(required) || !required.length || required.some((r) => !PPE.includes(r))) return { error: 'Pick at least one valid piece of gear' };
    data.requiredPpe = [...new Set(required)];
  }
  return { data };
}

/* GET /api/cameras */
router.get('/', asyncHandler(async (req, res) => {
  res.json((await prisma.camera.findMany({ orderBy: { id: 'asc' } })).map(cameraOut));
}));

/* POST /api/cameras  { name, zone, status?, required? }  — admin only; the id (CAM-09, ...) is generated */
router.post('/', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { data, error } = parse(req.body, false);
  if (error) return bad(res, error);
  const all = await prisma.camera.findMany({ select: { id: true } });
  const next = all.reduce((m, c) => Math.max(m, parseInt(c.id.replace(/\D/g, ''), 10) || 0), 0) + 1;
  const camera = await prisma.camera.create({ data: { id: 'CAM-' + String(next).padStart(2, '0'), ...data } });
  res.status(201).json(cameraOut(camera));
}));

/* PATCH /api/cameras/:id  { name?, zone?, status?, required? } */
router.patch('/:id', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const { data, error } = parse(req.body, true);
  if (error) return bad(res, error);
  try {
    res.json(cameraOut(await prisma.camera.update({ where: { id: req.params.id }, data })));
  } catch (e) {
    if (e.code === 'P2025') return bad(res, 'Camera not found', 404);
    throw e;
  }
}));

/* DELETE /api/cameras/:id — refused when the camera has incidents (set it offline instead) */
router.delete('/:id', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const id = req.params.id;
  if (!(await prisma.camera.findUnique({ where: { id } }))) return bad(res, 'Camera not found', 404);
  const n = await prisma.incident.count({ where: { cameraId: id } });
  if (n) return bad(res, `${id} has ${n} recorded incidents, so it can't be deleted. Set it to Offline instead.`, 409);
  await prisma.$transaction([
    prisma.worker.updateMany({ where: { cameraId: id }, data: { cameraId: null } }),
    prisma.ppeCheck.deleteMany({ where: { cameraId: id } }),
    prisma.camera.delete({ where: { id } })
  ]);
  res.json({ ok: true });
}));

module.exports = router;
