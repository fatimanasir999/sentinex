"""SENTINEX AI service (FastAPI).

  GET  /health                     model + service status (no login)
  GET  /classes                    what the model can detect
  POST /detect/image               one image -> detections + who is missing what
  POST /detect/image/annotated     same, returns the image with boxes drawn (JPEG)
  POST /videos/analyze             upload a recorded video -> job id
  GET  /jobs/{id}                  progress and, when finished, the violations found

Run:  uvicorn app.main:app --port 8000 --reload   (from the ai_service folder)
"""
import os
import tempfile
import threading
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path

import cv2
import httpx
import jwt
import numpy as np
from dotenv import load_dotenv
from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from .detector import Detector
from .ppe import DEFAULT_REQUIRED, PPE_CLASSES, check_people
from .video import analyze_video

load_dotenv()
MODEL_DIR = os.getenv("MODEL_DIR", "../sentinex_ai")
JWT_SECRET = os.getenv("JWT_SECRET", "")
AUTH_DISABLED = os.getenv("AUTH_DISABLED", "false").lower() == "true"
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:4000").rstrip("/")
INGEST_API_KEY = os.getenv("INGEST_API_KEY", "")
MAX_VIDEO_MB = int(os.getenv("MAX_VIDEO_MB", "300"))

state = {"det": None}
jobs: dict[str, dict] = {}
jobs_lock = threading.Lock()


@asynccontextmanager
async def lifespan(app):
    state["det"] = Detector(MODEL_DIR, conf=float(os.getenv("CONF_THRESHOLD", "0.35")))
    if not AUTH_DISABLED and not JWT_SECRET:
        print("WARNING: JWT_SECRET is not set, every request will be refused. Set it or use AUTH_DISABLED=true.")
    yield


app = FastAPI(title="SENTINEX AI service", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGIN", "http://localhost:3000").split(",")],
    allow_methods=["*"], allow_headers=["*"],
)


# ---------- auth: accepts the same JWT the Express backend issues at login ----------
def require_user(authorization: str | None = Header(default=None)):
    if AUTH_DISABLED:
        return {"id": 0, "role": "ADMIN"}
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Not signed in")
    try:
        # the Express backend puts a numeric user id in "sub", so skip PyJWT's string-only check
        p = jwt.decode(authorization[7:], JWT_SECRET, algorithms=["HS256"], options={"verify_sub": False})
    except jwt.PyJWTError:
        raise HTTPException(401, "Session expired, please sign in again")
    return {"id": p.get("sub"), "role": p.get("role")}


def require_operator(user=Depends(require_user)):
    if user["role"] not in ("ADMIN", "SUPERVISOR"):
        raise HTTPException(403, "You do not have permission to do this")
    return user


def parse_required(value: str | None):
    items = [s.strip() for s in (value or ",".join(DEFAULT_REQUIRED)).split(",") if s.strip()]
    bad = [i for i in items if i not in PPE_CLASSES]
    if bad or not items:
        raise HTTPException(400, f"required must be a comma list of: {', '.join(PPE_CLASSES)}")
    return items


async def read_image(file: UploadFile):
    raw = await file.read()
    img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(400, "That file is not a readable image")
    return img


# ---------- routes ----------
@app.get("/health")
def health():
    d = state["det"]
    return {"ok": d is not None, "model": "best.onnx", "provider": d.provider if d else None,
            "input_size": d.size if d else None, "classes": len(d.names) if d else 0}


@app.get("/classes")
def classes(_=Depends(require_user)):
    return {"detector_classes": state["det"].names, "ppe_rules": PPE_CLASSES, "default_required": DEFAULT_REQUIRED}


@app.post("/detect/image")
async def detect_image(file: UploadFile = File(...), required: str | None = Query(None, description="e.g. helmet,vest,gloves"),
                       conf: float = Query(0.35, ge=0.05, le=0.95), _=Depends(require_user)):
    img = await read_image(file)
    t0 = time.perf_counter()
    dets = state["det"].detect(img, conf)
    people = check_people(dets, parse_required(required))
    return {"width": img.shape[1], "height": img.shape[0], "ms": round((time.perf_counter() - t0) * 1000),
            "detections": dets, "people": people,
            "violations": [{"person": i, "ppe": m} for i, p in enumerate(people) for m in p["missing"]]}


@app.post("/detect/image/annotated")
async def detect_image_annotated(file: UploadFile = File(...), required: str | None = Query(None),
                                 conf: float = Query(0.35, ge=0.05, le=0.95), _=Depends(require_user)):
    img = await read_image(file)
    people = check_people(state["det"].detect(img, conf), parse_required(required))
    for p in people:
        x1, y1, x2, y2 = (int(v) for v in p["box"])
        bad = bool(p["missing"])
        colour = (77, 77, 255) if bad else (122, 224, 53)
        cv2.rectangle(img, (x1, y1), (x2, y2), colour, max(2, img.shape[1] // 500))
        label = ("NO " + ", ".join(p["missing"]).upper()) if bad else "OK"
        cv2.putText(img, label, (x1 + 4, max(y1 - 8, 16)), cv2.FONT_HERSHEY_SIMPLEX, max(0.5, img.shape[1] / 1800), colour, 2)
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 88])
    return Response(buf.tobytes(), media_type="image/jpeg")


def run_job(job_id, path, required, camera_id, push, sample_fps, min_frames, conf, filename, recorded_at=None):
    job = jobs[job_id]
    try:
        job["status"] = "running"
        result = analyze_video(state["det"], path, required, sample_fps, min_frames, conf,
                               progress=lambda p: job.update(progress=round(p, 3)))
        job.update(result=result, progress=1.0)
        if push:
            try:
                # the video starts at recorded_at; if not given, assume it ended when it was uploaded
                start_ms = recorded_at or int((job["created"] - result["duration_s"]) * 1000)
                job["pushed"] = push_to_backend(camera_id, filename, result, start_ms)
            except Exception as e:  # noqa: BLE001
                job["push_error"] = str(e)
        job["status"] = "done"  # set last, so the page sees the push result
    except Exception as e:  # noqa: BLE001 - report any failure on the job instead of crashing the worker
        job.update(status="failed", error=str(e))
    finally:
        Path(path).unlink(missing_ok=True)


def push_to_backend(camera_id, source, result, start_ms):
    """Send the violations to the Express API; the dashboard picks them up with no frontend change.
    Each incident gets the real time it happened in the video: recording start + its time in the video (UC-11)."""
    if not INGEST_API_KEY:
        raise RuntimeError("INGEST_API_KEY is not set in ai_service/.env")
    body = {"cameraId": camera_id, "source": source, "checks": result["people_tracked"],
            "incidents": [{"ppe": v["ppe"], "severity": v["severity"], "confidence": v["confidence"],
                           "trackId": v["track_id"], "ts": start_ms + int(v["video_time_s"] * 1000)} for v in result["violations"]]}
    r = httpx.post(f"{BACKEND_URL}/api/ingest/incidents", json=body, headers={"x-api-key": INGEST_API_KEY}, timeout=30)
    if r.status_code >= 400:
        raise RuntimeError(f"Backend refused the incidents ({r.status_code}): {r.text[:200]}")
    return r.json()


@app.post("/videos/analyze", status_code=202)
async def analyze(background: BackgroundTasks, file: UploadFile = File(...),
                  camera_id: str = Form("CAM-01"), required: str | None = Form(None),
                  push: bool = Form(False, description="also write the violations to the dashboard database"),
                  sample_fps: float = Form(4.0), min_frames: int = Form(3), conf: float = Form(0.35),
                  recorded_at: str | None = Form(None, description="ISO time the recording started; empty = it ended at upload"),
                  _=Depends(require_operator)):
    req = parse_required(required)
    if not (file.filename or "").lower().endswith((".mp4", ".avi", ".mov", ".mkv", ".webm")):
        raise HTTPException(400, "Unsupported or corrupted video file.")
    rec_ms = None
    if recorded_at:
        try:
            rec_ms = int(datetime.fromisoformat(recorded_at.replace("Z", "+00:00")).timestamp() * 1000)
        except ValueError:
            raise HTTPException(400, "Recording start time is not a valid date")
    fd, path = tempfile.mkstemp(suffix=Path(file.filename).suffix)
    size = 0
    with os.fdopen(fd, "wb") as out:
        while chunk := await file.read(1 << 20):
            size += len(chunk)
            if size > MAX_VIDEO_MB << 20:
                out.close()
                Path(path).unlink(missing_ok=True)
                raise HTTPException(413, f"Video is larger than {MAX_VIDEO_MB} MB")
            out.write(chunk)
    job_id = uuid.uuid4().hex[:12]
    with jobs_lock:
        for k in [k for k, v in jobs.items() if time.time() - v["created"] > 3600]:  # forget jobs older than an hour
            del jobs[k]
        jobs[job_id] = {"id": job_id, "status": "queued", "progress": 0.0, "created": time.time(), "file": file.filename,
                        "camera_id": camera_id, "result": None, "error": None, "pushed": None, "push_error": None}
    background.add_task(run_job, job_id, path, req, camera_id, push, sample_fps, min_frames, conf, file.filename, rec_ms)
    return {"job_id": job_id, "status": "queued"}


@app.get("/jobs/{job_id}")
def job_status(job_id: str, _=Depends(require_user)):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(404, "Unknown job (it may have expired or the service restarted)")
    return job
