const express = require('express');
const prisma = require('../db');
const asyncHandler = require('../lib/asyncHandler');

const router = express.Router();
const PPE = ['helmet', 'vest', 'gloves', 'goggles', 'shoes'];
const SEVERITY = ['high', 'medium', 'low'];

/* The AI service calls this with a shared key instead of a user login. */
router.use((req, res, next) => {
  const key = process.env.INGEST_API_KEY;
  if (!key) return res.status(503).json({ error: 'INGEST_API_KEY is not set on the backend' });
  if (req.headers['x-api-key'] !== key) return res.status(401).json({ error: 'Bad API key' });
  next();
});

/*
  POST /api/ingest/incidents
  { cameraId, source, checks, incidents: [{ ppe, severity, confidence, trackId, ts }] }
  `checks` = how many people were checked (adds to this hour's PpeCheck count, which drives the compliance %).
*/
router.post('/incidents', asyncHandler(async (req, res) => {
  const { cameraId, source, checks = 0, incidents = [] } = req.body || {};
  if (!cameraId || !source || !Array.isArray(incidents)) return res.status(400).json({ error: 'cameraId, source and incidents[] are required' });
  if (incidents.length > 500) return res.status(400).json({ error: 'Too many incidents in one request (max 500)' });
  for (const i of incidents) {
    if (!PPE.includes(i.ppe) || !SEVERITY.includes(i.severity)) return res.status(400).json({ error: 'Invalid ppe or severity' });
  }
  const camera = await prisma.camera.findUnique({ where: { id: String(cameraId) } });
  if (!camera) return res.status(404).json({ error: `Camera ${cameraId} does not exist` });

  const hourStart = new Date(Math.floor(Date.now() / 3600e3) * 3600e3);
  const created = await prisma.$transaction(async (tx) => {
    const last = await tx.incident.findFirst({ orderBy: { id: 'desc' }, select: { code: true } });
    let n = last ? parseInt(last.code.replace('INC-', ''), 10) + 1 : 1000;
    const rows = incidents.map((i) => ({
      code: 'INC-' + n++, ts: new Date(i.ts || Date.now()), cameraId: camera.id, ppe: i.ppe, severity: i.severity,
      confidence: Number(i.confidence) || 0, trackId: parseInt(i.trackId, 10) || 0, source: String(source)
    }));
    if (rows.length) await tx.incident.createMany({ data: rows });
    if (checks > 0) {
      await tx.ppeCheck.upsert({
        where: { cameraId_hourStart: { cameraId: camera.id, hourStart } },
        create: { cameraId: camera.id, hourStart, count: Math.round(checks) },
        update: { count: { increment: Math.round(checks) } }
      });
    }
    return rows.map((r) => r.code);
  });
  res.status(201).json({ created: created.length, codes: created });
}));

module.exports = router;
