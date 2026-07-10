"""sbd_mask.onnx(MobileNetV2 이진 분류) 마스크 착용 분류.

원본 sbd_mask deploy.py와 동일 전처리: RGB, /255, 224x224, mean/std 없음.
출력 [1,2]에서 인덱스 1 = 마스크 착용, 인덱스 0 = 미착용 (원본 데모 기준 확인).
"""

from __future__ import annotations

import numpy as np
from PIL import Image

from app.vision.yolo_common import Box

INPUT_SIZE = 224


def _softmax(logits: np.ndarray) -> np.ndarray:
    e = np.exp(logits - logits.max())
    return e / e.sum()


def crop_face(img: Image.Image, box: Box, margin: float = 0.0) -> Image.Image:
    mx, my = (box.x2 - box.x1) * margin, (box.y2 - box.y1) * margin
    x1 = max(0, int(box.x1 - mx))
    y1 = max(0, int(box.y1 - my))
    x2 = min(img.width, int(box.x2 + mx))
    y2 = min(img.height, int(box.y2 + my))
    if x2 <= x1 or y2 <= y1:
        return img
    return img.crop((x1, y1, x2, y2))


def classify_mask(img: Image.Image, box: Box) -> tuple[bool, float]:
    """얼굴 박스 크롭 → (마스크 착용 여부, 해당 클래스 확률)."""
    from app.vision.model_registry import get_registry

    registry = get_registry()
    crop = crop_face(img, box).resize((INPUT_SIZE, INPUT_SIZE))
    arr = np.asarray(crop, dtype=np.float32) / 255.0  # RGB
    inp = np.ascontiguousarray(arr.transpose(2, 0, 1)[None])

    session = registry.mask_session
    logits = session.run(None, {session.get_inputs()[0].name: inp})[0][0]
    probs = _softmax(logits)
    masked = bool(np.argmax(probs) == 1)
    return masked, float(probs.max())
