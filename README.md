# SENTINEX — PPE Safety Monitoring Dashboard

Next.js (React) frontend + Express / Prisma / PostgreSQL backend + FastAPI AI service (YOLO via ONNX Runtime).

```
sentinex/
├── docker-compose.yml        PostgreSQL 16 for local development
├── backend/                  REST API
│   ├── prisma/schema.prisma  database schema (User, Camera, Incident, PpeCheck, Worker)
│   ├── prisma/seed.js        demo data (5 cameras, ~125 incidents, 10 workers, users)
│   └── src/                  server.js, routes/, middleware/, lib/
├── ai_service/               FastAPI service around sentinex_ai/best.onnx (detect, video analysis)
├── sentinex_ai/              trained model files: best.pt, best.onnx, classes.json, test.mp4
└── frontend/                 Next.js 14 (App Router)
    └── src/
        ├── app/              pages: /login, /dashboard, /incidents, /workers, /metrics, /cameras
        ├── components/       Sidebar, Topbar, charts (LineChart, DonutChart, BarChart…), tables, drawer
        ├── context/          AppContext — login, data loading, filters
        ├── lib/              api client, analytics helpers, constants, demo data
        └── styles/globals.css   the single stylesheet
```

## What you need

- Node.js 18 or newer
- PostgreSQL 14+ **or** Docker (the compose file starts PostgreSQL for you)

## Run it (with the database)

**1. Start PostgreSQL**

```bash
docker compose up -d
```
Without Docker, create an empty database and user yourself and put them in `DATABASE_URL` below.

**2. Backend** (terminal 1)

```bash
cd backend
cp .env.example .env        # Windows: copy .env.example .env   — then set JWT_SECRET to any long random text
npm install                 # also runs "prisma generate"
npm run db:push             # creates the tables
npm run db:seed             # fills them with demo data
npm run dev                 # API on http://localhost:4000
```

**3. Frontend** (terminal 2)

```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev                 # http://localhost:3000
```

**4. Sign in** at http://localhost:3000

| Account | Password | Can do |
|---|---|---|
| `admin@sentinex.com` | `admin123` | everything, including resolving incidents |
| `viewer@sentinex.com` | `viewer123` | read-only (Resolve is refused with 403) |

These two demo passwords are older than the password rules below, so they still sign in, but a new password set for them must follow the rules.
**Change these passwords before showing the project to anyone else.**

"Login card" sign-in is turned off for this phase because it skips the password. To bring it back, set `CARD_LOGIN_ENABLED=true` in `backend/.env` and `NEXT_PUBLIC_CARD_LOGIN=true` in `frontend/.env.local`.

### Deactivating users

Users are never deleted. **Deactivate** on the Users page stops that person signing in (and signs out any open session); **Reactivate** lets them back in. Their history is kept. This needs the `active` column, so run `npm run db:push` in `backend/` once after pulling.

### Account rules

Checked in the Users form and again by the API (`backend/src/lib/validate.js`, copied in `frontend/src/lib/validate.js`):

| Field | Rule |
|---|---|
| Name | 2 to 50 characters, starts with a letter, only letters, spaces and `. ' -` |
| Email | at most 100 characters, one `@`, a real-looking domain (`name@company.com`), no spaces or odd symbols; stored in lowercase |
| Password | 8 to 64 characters, no spaces, at least one uppercase letter, lowercase letter, number and symbol, not the same as the email |
| Login | 5 wrong passwords in a row lock the account for 15 minutes ("Too many attempts, try again later"). A correct login resets the count; an admin setting a new password unlocks it. |

After pulling this change run `npm run db:push` in `backend/` once, to add the `failedLogins` and `lockedUntil` columns.

### Demo data stays current

The seed stamps its incidents relative to when it ran. So you don't have to reseed before a demo, the backend moves the demo data forward to the current time on start-up and every hour (`backend/src/lib/demoClock.js`). Only demo incidents (source starting with `demo/`), PPE-check rows and seeded workers move; incidents from real video analysis are never touched. Set `DEMO_TIME_SHIFT=false` in `backend/.env` to turn it off.

## AI service (FastAPI)

```bash
cd ai_service
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env      # JWT_SECRET must match backend/.env; INGEST_API_KEY must match too
uvicorn app.main:app --port 8000
```
Use **Python 3.10 to 3.13** (ONNX Runtime has no build for 3.14+ yet). On a Mac with only a newer Python: `pip3 install uv && uv python install 3.12`, then create the venv with that Python. If `pip` starts compiling OpenCV, add `--only-binary=:all:`.

Interactive docs: http://localhost:8000/docs. It reads `../sentinex_ai/best.onnx` (override with `MODEL_DIR`) and accepts the same login token as the Express API.

| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | model loaded? (no login) |
| GET | `/classes` | model classes and the PPE rules |
| POST | `/detect/image` | image file, optional `required=helmet,vest` and `conf` → detections, people, missing gear |
| POST | `/detect/image/annotated` | same, returns a JPEG with boxes drawn |
| POST | `/videos/analyze` | video file + `camera_id`, `required`, `push`, optional `recorded_at` (ISO start time; incidents are stamped start + their time in the video, default: the video ended at upload) → `{ job_id }` (ADMIN / SUPERVISOR only) |
| GET | `/jobs/{id}` | progress, and the violations when done |

With `push=true` the service posts the violations to `POST /api/ingest/incidents` on the Express backend (protected by `INGEST_API_KEY` in both `.env` files), so they appear on the dashboard. The frontend page **Video analysis** uses all of this. Set `NEXT_PUBLIC_AI_URL` in `frontend/.env.local` if the service is not on port 8000.

How a violation is decided: SH17 has no "no helmet" class, so an item counts as worn when its box centre falls inside a person box (helmet and goggles in the upper part, shoes in the lower part). A person missing it for 3 sampled frames in a row (about 4 frames per second) is reported once per track. Known limit: the model can miss gear on close-up or back views, so these are leads for a person to review.

## Run the frontend only (no database)

In `frontend/.env.local` set `NEXT_PUBLIC_USE_DEMO=true`, run `npm run dev`, and sign in with any email and password. The data is generated in the browser.

## API

All routes except login need `Authorization: Bearer <token>`.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/login` | `{ email, password }` → `{ token, user }` |
| POST | `/api/auth/card` | `{ cardId }` → `{ token, user }` (off unless `CARD_LOGIN_ENABLED=true`) |
| GET | `/api/auth/me` | current user |
| GET | `/api/bootstrap` | cameras, 60 days of incidents and PPE checks, workers (what the dashboard loads) |
| GET | `/api/incidents` | filters: `from`, `to`, `camera`, `status`, `severity`, `limit` |
| PATCH | `/api/incidents/:code` | `{ status: "open" \| "reviewed" \| "resolved" }` (ADMIN / SUPERVISOR only) |
| GET | `/api/cameras`, `/api/workers` | lists |
| GET | `/api/health` | no auth |
| POST | `/api/ingest/incidents` | AI service only, header `x-api-key`: `{ cameraId, source, checks, incidents[] }` |

## Connecting the AI pipeline (UC-07)

The detector only has to insert rows into `Incident` (and, for the compliance %, count its checks in `PpeCheck`). The dashboard shows them without any frontend change. Example:

```js
await prisma.incident.create({ data: {
  code: 'INC-5001', ts: new Date(), cameraId: 'CAM-02', ppe: 'helmet',
  severity: 'high', confidence: 0.91, trackId: 17, source: 'clip_3.mp4'
}});
```

## Notes

- The seed data is generated relative to the time you run it, so it ages. Run `npm run db:seed` again for fresh "last 7 days" data (it replaces the demo data; users are kept).
- `npm run db:push` is the quick way to create tables. When you start changing the schema for real, use `npm run db:migrate` to keep migration files.
- The dashboard loads 60 days of data in one request and computes the charts in the browser. That is fine for a demo; for large data move the aggregation into SQL endpoints.
- Not built yet: worker-to-incident links and real camera streams. The camera picture on the dashboard is an illustration.
- If `npm install` in `backend/` fails while downloading the Prisma engine, you are behind a firewall or proxy that blocks `binaries.prisma.sh`.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Could not load dashboard. Please try again." (Cannot reach the backend) | start the backend, or check `NEXT_PUBLIC_API_URL` in `frontend/.env.local` |
| CORS error in the browser console | put the frontend's address in `CORS_ORIGIN` in `backend/.env` and restart the backend |
| `P1001 Can't reach database server` | PostgreSQL is not running or `DATABASE_URL` is wrong |
| Changed `.env.local` but nothing changed | restart `npm run dev` (Next.js reads it at start-up) |
