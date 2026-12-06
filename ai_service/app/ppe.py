"""Turns raw detections into 'this person is missing X' decisions.

SH17 has no "no helmet" class, so a violation is the *absence* of a PPE detection on a person:
an item counts as worn when its box centre falls inside the person box (in the expected body region).
"""

# dashboard PPE type -> model class names that satisfy it
PPE_CLASSES = {
    "helmet": ["helmet"],
    "vest": ["safety-vest", "safety-suit"],
    "gloves": ["gloves"],
    "goggles": ["glasses", "face-guard"],
    "shoes": ["shoes"],
}
# where on the person box (0 = top, 1 = bottom) the item's centre should be
REGION = {"helmet": (0.0, 0.40), "goggles": (0.0, 0.45), "shoes": (0.60, 1.0)}
SEVERITY = {"helmet": "high", "vest": "medium", "goggles": "medium", "gloves": "low", "shoes": "low"}
DEFAULT_REQUIRED = ["helmet", "vest"]


def _centre(b):
    return (b[0] + b[2]) / 2, (b[1] + b[3]) / 2


def check_people(dets, required=None, min_person_conf=0.4):
    """One entry per detected person: which required PPE is worn and which is missing."""
    required = [r for r in (required or DEFAULT_REQUIRED) if r in PPE_CLASSES]
    items = [d for d in dets if d["name"] != "person"]
    people = []
    for d in dets:
        if d["name"] != "person" or d["conf"] < min_person_conf:
            continue
        x1, y1, x2, y2 = d["box"]
        ph = max(y2 - y1, 1.0)
        worn, missing = [], []
        for ppe in required:
            lo, hi = REGION.get(ppe, (0.0, 1.0))
            found = False
            for it in items:
                if it["name"] not in PPE_CLASSES[ppe]:
                    continue
                cx, cy = _centre(it["box"])
                if x1 <= cx <= x2 and y1 + lo * ph <= cy <= y1 + hi * ph:
                    found = True
                    break
            (worn if found else missing).append(ppe)
        people.append({"box": d["box"], "conf": d["conf"], "worn": worn, "missing": missing})
    return people
