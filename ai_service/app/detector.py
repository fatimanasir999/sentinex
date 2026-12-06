"""ONNX Runtime wrapper around the exported YOLO model (best.onnx).

The export has a single output of shape [1, 4 + n_classes, n_anchors]: box centre x/y, width, height,
then one score per class (no separate objectness score). We letterbox the frame to the model size,
run it, and do per-class NMS ourselves.
"""
import json
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort


class Detector:
    def __init__(self, model_dir: str, conf: float = 0.35, iou: float = 0.5):
        model_dir = Path(model_dir)
        self.names = json.loads((model_dir / "classes.json").read_text())["names"]
        self.conf, self.iou = conf, iou
        providers = [p for p in ("CUDAExecutionProvider", "CPUExecutionProvider") if p in ort.get_available_providers()]
        self.session = ort.InferenceSession(str(model_dir / "best.onnx"), providers=providers)
        inp = self.session.get_inputs()[0]
        self.input_name = inp.name
        self.size = int(inp.shape[2])  # 960 for this model
        self.provider = self.session.get_providers()[0]

    def _letterbox(self, img):
        h, w = img.shape[:2]
        r = self.size / max(h, w)
        nh, nw = round(h * r), round(w * r)
        resized = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_LINEAR)
        top, left = (self.size - nh) // 2, (self.size - nw) // 2
        canvas = np.full((self.size, self.size, 3), 114, dtype=np.uint8)
        canvas[top:top + nh, left:left + nw] = resized
        return canvas, r, left, top

    def detect(self, img_bgr, conf: float | None = None):
        """Returns a list of {cls, name, conf, box:[x1,y1,x2,y2]} in original-image pixels."""
        conf = self.conf if conf is None else conf
        h, w = img_bgr.shape[:2]
        canvas, r, left, top = self._letterbox(img_bgr)
        blob = canvas[:, :, ::-1].transpose(2, 0, 1)[None].astype(np.float32) / 255.0
        out = self.session.run(None, {self.input_name: np.ascontiguousarray(blob)})[0][0].T  # [anchors, 4+nc]
        scores = out[:, 4:]
        cls = scores.argmax(1)
        confs = scores[np.arange(len(cls)), cls]
        keep = confs >= conf
        if not keep.any():
            return []
        out, cls, confs = out[keep], cls[keep], confs[keep]
        cx, cy, bw, bh = out[:, 0], out[:, 1], out[:, 2], out[:, 3]
        x1 = np.clip((cx - bw / 2 - left) / r, 0, w)
        y1 = np.clip((cy - bh / 2 - top) / r, 0, h)
        x2 = np.clip((cx + bw / 2 - left) / r, 0, w)
        y2 = np.clip((cy + bh / 2 - top) / r, 0, h)
        # per-class NMS: shift boxes by class id so different classes never suppress each other
        off = cls * 10000.0
        rects = np.stack([x1 + off, y1, x2 - x1, y2 - y1], 1).tolist()
        idx = cv2.dnn.NMSBoxes(rects, confs.tolist(), conf, self.iou)
        dets = []
        for i in np.array(idx).flatten():
            c = int(cls[i])
            dets.append({"cls": c, "name": self.names[c], "conf": round(float(confs[i]), 3),
                         "box": [round(float(v), 1) for v in (x1[i], y1[i], x2[i], y2[i])]})
        return dets
