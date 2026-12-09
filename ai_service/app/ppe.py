"""Turns raw detections into 'this person is missing X' decisions.

SH17 has no "no helmet" class, so a violation is the *absence* of a PPE detection on a person.
An item only counts as WORN when it sits where it is worn, not just anywhere near the person:

  helmet   on the person's detected head (above its middle), so a helmet held in the hand,
           at the shoulder or beside the head is a violation
  goggles  on the detected head or face
  vest     on the torso (centre of the body, chest to hips), so a vest carried over the arm
           or in the hand is a violation
  gloves   on a detected hand
  shoes    at the feet (bottom of the person box)

If the model finds no head / hands for a person (e.g. head turned away or hidden by the helmet),
a stricter body-region check on the person box is used instead.
"""

# dashboard PPE type -> model class names that satisfy it
PPE_CLASSES = {
    "helmet": ["helmet"],
    "vest": ["safety-vest", "safety-suit"],
    "gloves": ["gloves"],
    "goggles": ["glasses", "face-guard"],
    "shoes": ["shoes"],
}
SEVERITY = {"helmet": "high", "vest": "medium", "goggles": "medium", "gloves": "low", "shoes": "low"}
DEFAULT_REQUIRED = ["helmet", "vest"]

# Fallback regions on the person box, as fractions: (x_lo, x_hi, y_lo, y_hi), 0 = left/top, 1 = right/bottom.
FALLBACK = {
    "helmet": (0.20, 0.80, 0.00, 0.18),    # top of the head only, roughly centred
    "goggles": (0.20, 0.80, 0.00, 0.22),
    "vest": (0.25, 0.75, 0.15, 0.65),      # torso: centre third of the width, chest to hips
    "gloves": (0.00, 1.00, 0.00, 1.00),    # no hands found: anywhere on the person
    "shoes": (0.00, 1.00, 0.60, 1.00),
}


def _centre(b):
    return (b[0] + b[2]) / 2, (b[1] + b[3]) / 2


def _inter(a, b):
    w = min(a[2], b[2]) - max(a[0], b[0])
    h = min(a[3], b[3]) - max(a[1], b[1])
    return max(w, 0.0) * max(h, 0.0)


def _area(b):
    return max(b[2] - b[0], 0.0) * max(b[3] - b[1], 0.0)


def _covered(item, part):
    """Share of the item's box that lies on the body part."""
    return _inter(item, part) / max(_area(item), 1.0)


def _in_region(item, person, region):
    x1, y1, x2, y2 = person
    w, h = max(x2 - x1, 1.0), max(y2 - y1, 1.0)
    xl, xh, yl, yh = region
    cx, cy = _centre(item)
    return x1 + xl * w <= cx <= x1 + xh * w and y1 + yl * h <= cy <= y1 + yh * h


def _parts(person, dets, names, max_y):
    """Body-part boxes (e.g. heads) whose centre is inside this person box, above max_y of its height."""
    x1, y1, x2, y2 = person
    h = max(y2 - y1, 1.0)
    out = []
    for d in dets:
        if d["name"] in names:
            cx, cy = _centre(d["box"])
            if x1 <= cx <= x2 and y1 <= cy <= y1 + max_y * h:
                out.append(d["box"])
    return out


def _worn(ppe, item, person, heads, faces, hands):
    if ppe == "helmet":
        if heads:
            # on the head: covers a good part of it and sits on its upper half (not beside or below it)
            return any(_covered(item, hd) >= 0.30 and _centre(item)[1] <= _centre(hd)[1]
                       and hd[0] <= _centre(item)[0] <= hd[2] for hd in heads)
        return _in_region(item, person, FALLBACK["helmet"])
    if ppe == "goggles":
        parts = heads + faces
        if parts:
            return any(_covered(item, p) >= 0.50 for p in parts)
        return _in_region(item, person, FALLBACK["goggles"])
    if ppe == "gloves":
        if hands:
            return any(_covered(item, hd) >= 0.30 or _covered(hd, item) >= 0.30 for hd in hands)
        return _in_region(item, person, FALLBACK["gloves"])
    return _in_region(item, person, FALLBACK[ppe])   # vest, shoes


def check_people(dets, required=None, min_person_conf=0.4):
    """One entry per detected person: which required PPE is worn and which is missing."""
    required = [r for r in (required or DEFAULT_REQUIRED) if r in PPE_CLASSES]
    items = [d for d in dets if d["name"] != "person"]
    people = []
    for d in dets:
        if d["name"] != "person" or d["conf"] < min_person_conf:
            continue
        box = d["box"]
        heads = _parts(box, items, ("head",), 0.35)
        faces = _parts(box, items, ("face",), 0.35)
        hands = _parts(box, items, ("hands",), 1.0)
        worn, missing = [], []
        for ppe in required:
            found = any(it["name"] in PPE_CLASSES[ppe] and _worn(ppe, it["box"], box, heads, faces, hands) for it in items)
            (worn if found else missing).append(ppe)
        people.append({"box": box, "conf": d["conf"], "worn": worn, "missing": missing})
    return people
