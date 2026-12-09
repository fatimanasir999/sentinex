"""Recorded-video analysis (UC-07): sample frames, detect, track, and report each violation once."""
from collections import defaultdict

import cv2

from .ppe import SEVERITY, check_people
from .tracker import IouTracker, contain, iou


def _dedupe(people):
    """Drop a second box on the same person (overlapping or sitting inside a stronger one)."""
    keep = []
    for p in sorted(people, key=lambda x: -x["conf"]):
        if all(iou(p["box"], k["box"]) < 0.6 and contain(p["box"], k["box"]) < 0.85 for k in keep):
            keep.append(p)
    return keep


def analyze_video(det, path, required, sample_fps=4.0, min_frames=3, conf=None, progress=None):
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise ValueError("Unsupported or corrupted video file.")
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 0
    step = max(1, round(fps / sample_fps))
    tracker = IouTracker()
    # (track, ppe) -> {"n": frames missing, "conf": [..], "first": seconds}
    miss = defaultdict(lambda: {"n": 0, "conf": [], "first": None})
    seen = defaultdict(int)       # track -> frames seen
    span = {}                     # track -> [first, last] seconds
    reported, violations = set(), []
    idx = sampled = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if idx % step == 0:
            sampled += 1
            t = idx / fps
            people = _dedupe(check_people(det.detect(frame, conf), required, min_person_conf=0.5))
            ids = tracker.update([p["box"] for p in people])
            for tid, p in zip(ids, people):
                seen[tid] += 1
                span[tid] = [span[tid][0] if tid in span else t, t]
                for ppe in p["missing"]:
                    m = miss[(tid, ppe)]
                    m["n"] += 1
                    m["conf"].append(p["conf"])
                    if m["first"] is None:
                        m["first"] = t
                    if m["n"] >= min_frames and (tid, ppe) not in reported:
                        reported.add((tid, ppe))
                        violations.append({"track_id": tid, "ppe": ppe, "severity": SEVERITY[ppe],
                                           "confidence": round(sum(m["conf"]) / len(m["conf"]), 2),
                                           "video_time_s": round(m["first"], 1)})
            if progress and total:
                progress(min(idx / total, 1.0))
        idx += 1
    cap.release()
    if idx == 0:
        raise ValueError("Unsupported or corrupted video file.")   # opened, but no frame could be read
    people_tracked = sum(1 for n in seen.values() if n >= min_frames)
    return {
        "frames_read": idx, "frames_analysed": sampled, "duration_s": round(idx / fps, 1),
        "people_tracked": people_tracked, "required": required,
        "tracks": [{"id": t, "frames": n, "first_s": round(span[t][0], 1), "last_s": round(span[t][1], 1)} for t, n in sorted(seen.items())],
        "violations": sorted(violations, key=lambda v: v["video_time_s"]),
    }
