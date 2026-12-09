/*
  Keeps the seeded demo data looking current.
  The seed stamps its incidents relative to when it ran ("2 hours ago"), so a day later the
  "24 h" views would be empty. On start-up (and then every hour) this moves the demo data
  forward by whole hours, so it looks as if the seed had just run. Spacing between records is kept.

  Only demo records move: incidents whose source starts with "demo/" (uploaded videos never
  contain "/"), PPE-check rows up to the demo data's last hour, and the seeded workers (W-...).
  Incidents from real video analysis are never touched.

  Turn it off with DEMO_TIME_SHIFT=false in backend/.env.
*/
const prisma = require('../db');

const H = 3600e3;
const DEMO = 'demo/%';

async function shiftDemoData() {
  // The seed sets createdAt of every demo incident to the moment it ran; each shift moves it too.
  const [{ anchor }] = await prisma.$queryRaw`SELECT MAX("createdAt") AS anchor FROM "Incident" WHERE "source" LIKE ${DEMO}`;
  if (!anchor) return 0;
  const hours = Math.floor((Date.now() - anchor.getTime()) / H);
  if (hours < 1) return 0;
  const shift = `${hours} hours`;
  const lastHour = new Date(Math.floor(anchor.getTime() / H) * H);

  await prisma.$transaction([
    prisma.$executeRaw`UPDATE "Incident" SET "ts" = "ts" + ${shift}::interval, "createdAt" = "createdAt" + ${shift}::interval WHERE "source" LIKE ${DEMO}`,
    // A demo PPE-check row landing on an hour that real analysis already wrote to: add its count there instead.
    prisma.$executeRaw`UPDATE "PpeCheck" r SET "count" = r."count" + d."count" FROM "PpeCheck" d
      WHERE d."hourStart" <= ${lastHour} AND r."hourStart" > ${lastHour} AND r."cameraId" = d."cameraId" AND r."hourStart" = d."hourStart" + ${shift}::interval`,
    prisma.$executeRaw`DELETE FROM "PpeCheck" d USING "PpeCheck" r
      WHERE d."hourStart" <= ${lastHour} AND r."hourStart" > ${lastHour} AND r."cameraId" = d."cameraId" AND r."hourStart" = d."hourStart" + ${shift}::interval`,
    // Two steps, because moving rows straight into place can hit a row that has not moved yet (same camera and hour)
    prisma.$executeRaw`UPDATE "PpeCheck" SET "hourStart" = "hourStart" + interval '1000 years' WHERE "hourStart" <= ${lastHour}`,
    prisma.$executeRaw`UPDATE "PpeCheck" SET "hourStart" = "hourStart" - interval '1000 years' + ${shift}::interval WHERE "hourStart" > now() + interval '500 years'`,
    prisma.$executeRaw`UPDATE "Worker" SET "lastSeenAt" = "lastSeenAt" + ${shift}::interval WHERE "id" LIKE 'W-%'`
  ]);
  return hours;
}

function startDemoClock() {
  if (process.env.DEMO_TIME_SHIFT === 'false') return;
  const run = () => shiftDemoData()
    .then((h) => { if (h) console.log(`Demo data moved forward ${h} hour(s) to stay current`); })
    .catch((e) => console.error('Could not move demo data forward:', e.message));
  run();
  setInterval(run, H).unref();
}

module.exports = { startDemoClock, shiftDemoData };
