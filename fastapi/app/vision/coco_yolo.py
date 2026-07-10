"""차량/사람 검출 (COCO 사전학습 YOLOv8n, yolov8n-vehicle.onnx 공유 모델).

VehicleDetector.java / PersonDetector.java 포팅. 출력 [1,84,8400]
(row0-3=cx,cy,w,h, row4-83=80개 COCO 클래스 점수, objectness 없는 v8 구조).
"""

from __future__ import annotations

import io

import numpy as np
from PIL import Image

from app.vision.lpr.detector import preprocess
from app.vision.yolo_common import INPUT_SIZE, Box, nms

CONF_THRESH = 0.4
IOU_THRESH = 0.45

VEHICLE_CLASS_IDS = {2, 3, 5, 7}  # car, motorcycle, bus, truck
PERSON_CLASS_ID = 0


def _run_yolo(jpeg_bytes: bytes) -> tuple[np.ndarray, int, int]:
    from app.vision.model_registry import get_registry

    registry = get_registry()
    img = Image.open(io.BytesIO(jpeg_bytes)).convert("RGB")
    inp = preprocess(img)
    input_name = registry.yolo_session.get_inputs()[0].name
    raw = registry.yolo_session.run(None, {input_name: inp})[0][0]  # [84,8400]
    return raw, img.width, img.height


def _postprocess_multiclass(
    raw: np.ndarray,
    img_w: int,
    img_h: int,
    allowed_ids: set[int],
    best_only_class: int | None,
    conf_thresh: float = CONF_THRESH,
) -> list[Box]:
    scale_x, scale_y = img_w / INPUT_SIZE, img_h / INPUT_SIZE
    candidates: list[Box] = []
    num_boxes = raw.shape[1]
    for i in range(num_boxes):
        if best_only_class is not None:
            score = float(raw[4 + best_only_class, i])
            if score < conf_thresh:
                continue
            best_class, best_score = best_only_class, score
        else:
            best_class, best_score = -1, conf_thresh
            for cid in allowed_ids:
                s = float(raw[4 + cid, i])
                if s > best_score:
                    best_class, best_score = cid, s
            if best_class < 0:
                continue
        cx, cy = float(raw[0, i]) * scale_x, float(raw[1, i]) * scale_y
        w, h = float(raw[2, i]) * scale_x, float(raw[3, i]) * scale_y
        candidates.append(Box(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, best_score, best_class))
    return nms(candidates, IOU_THRESH)


def detect_vehicles(jpeg_bytes: bytes) -> list[Box]:
    raw, w, h = _run_yolo(jpeg_bytes)
    return _postprocess_multiclass(raw, w, h, VEHICLE_CLASS_IDS, best_only_class=None)


def detect_persons(jpeg_bytes: bytes, conf_thresh: float = CONF_THRESH) -> list[Box]:
    """conf_thresh: 기본 CONF_THRESH(0.4). 야간강화모드(perimeter_runner)에서 저조도
    상황의 검출 누락을 줄이기 위해 더 낮은 값을 넘길 수 있다."""
    raw, w, h = _run_yolo(jpeg_bytes)
    return _postprocess_multiclass(raw, w, h, set(), best_only_class=PERSON_CLASS_ID, conf_thresh=conf_thresh)
