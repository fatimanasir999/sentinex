"""Small tracker so one person keeps one id across sampled frames.

Matches by box overlap (IoU) first, then falls back to centre distance, so a person who moves
quickly or is briefly half-hidden is not given a new id (which used to count as an extra person).
"""


def iou(a, b):
    ix1, iy1, ix2, iy2 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def contain(a, b):
    """Share of the smaller box that lies inside the other (1.0 = fully inside)."""
    ix1, iy1, ix2, iy2 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
    small = min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]))
    return inter / small if small > 0 else 0.0


def _score(tbox, b):
    o = iou(tbox, b)
    if o >= 0.2:
        return o
    tcx, tcy = (tbox[0] + tbox[2]) / 2, (tbox[1] + tbox[3]) / 2
    bcx, bcy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    size = max(tbox[2] - tbox[0], tbox[3] - tbox[1], 1.0)
    d = ((tcx - bcx) ** 2 + (tcy - bcy) ** 2) ** 0.5 / size
    return 0.2 if d < 0.5 else 0.0   # close enough to be the same person


class IouTracker:
    def __init__(self, iou_thresh: float = 0.2, max_age: int = 12):
        self.iou_thresh, self.max_age = iou_thresh, max_age
        self.tracks = {}  # id -> {"box", "age"}
        self.next_id = 1

    def update(self, boxes):
        """boxes: list of [x1,y1,x2,y2]. Returns a track id for each box."""
        pairs = sorted(((_score(t["box"], b), tid, bi) for tid, t in self.tracks.items() for bi, b in enumerate(boxes)), reverse=True)
        ids, used_t = [None] * len(boxes), set()
        for score, tid, bi in pairs:
            if score < self.iou_thresh:
                break
            if tid in used_t or ids[bi] is not None:
                continue
            ids[bi] = tid
            used_t.add(tid)
            self.tracks[tid] = {"box": boxes[bi], "age": 0}
        for bi, b in enumerate(boxes):
            if ids[bi] is None:
                ids[bi] = self.next_id
                self.tracks[self.next_id] = {"box": b, "age": 0}
                used_t.add(self.next_id)
                self.next_id += 1
        for tid in list(self.tracks):
            if tid not in used_t:
                self.tracks[tid]["age"] += 1
                if self.tracks[tid]["age"] > self.max_age:
                    del self.tracks[tid]
        return ids
