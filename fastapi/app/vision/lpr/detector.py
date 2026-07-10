"""번호판 YOLO 검출 (LprDetector.java 포팅).

모델: license-plate-finetune-v1s.onnx, 입력 [1,3,640,640] NCHW float32 [0,1] RGB,
출력 [1,5,8400] (row0-3=cx,cy,w,h(640 기준 픽셀), row4=confidence, 단일클래스).
"""

from __future__ import annotations

import io

import numpy as np
from PIL import Image

from app.vision.yolo_common import INPUT_SIZE, Box, nms

CONF_THRESH = 0.5
IOU_THRESH = 0.45


def preprocess(img: Image.Image) -> np.ndarray:
    resized = img.convert("RGB").resize((INPUT_SIZE, INPUT_SIZE), Image.BILINEAR)
    arr = np.asarray(resized, dtype=np.float32) / 255.0  # HWC, R,G,B 순서
    return arr.transpose(2, 0, 1)[None, ...]  # [1,3,640,640]


def postprocess(raw: np.ndarray, img_w: int, img_h: int) -> list[Box]:
    """raw shape [5, 8400]."""
    scale_x, scale_y = img_w / INPUT_SIZE, img_h / INPUT_SIZE
    conf_row = raw[4]
    keep_idx = np.where(conf_row >= CONF_THRESH)[0]
    candidates = []
    for i in keep_idx:
        conf = float(conf_row[i])
        cx, cy = raw[0, i] * scale_x, raw[1, i] * scale_y
        w, h = raw[2, i] * scale_x, raw[3, i] * scale_y
        candidates.append(Box(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, conf))
    return nms(candidates, IOU_THRESH)


def crop_safe(img: Image.Image, x1: int, y1: int, x2: int, y2: int) -> Image.Image:
    x, y = max(0, x1), max(0, y1)
    w = min(img.width, x2) - x
    h = min(img.height, y2) - y
    if w <= 0 or h <= 0:
        return img
    return img.crop((x, y, x + w, y + h))


def detect_plate_boxes(jpeg_bytes: bytes) -> tuple[list[Box], Image.Image]:
    from app.vision.model_registry import get_registry

    registry = get_registry()
    img = Image.open(io.BytesIO(jpeg_bytes)).convert("RGB")
    inp = preprocess(img)
    input_name = registry.lpr_session.get_inputs()[0].name
    raw = registry.lpr_session.run(None, {input_name: inp})[0][0]  # [1,5,8400] -> [5,8400]
    boxes = postprocess(raw, img.width, img.height)
    return boxes, img
