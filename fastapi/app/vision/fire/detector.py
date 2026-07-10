"""화재/연기(단일클래스 "fire") YOLOv5 검출.

모델: fire_yolov5s.onnx — spacewalk01/yolov5-fire-detection(MIT License)의
model/yolov5s_best.pt를 YOLOv5 640x640 입력으로 ONNX(opset12) 변환한 것.
원본 학습 데이터는 Kaggle fire-and-gun-dataset 중 fire 클래스만 필터링, 10에폭 학습
(README에 적색 조명을 화재로 오인식하는 사례가 있다고 명시된 저품질 모델 — 실기기
검증 및 confidence 임계값 튜닝 필요).

전처리는 이 저장소의 다른 YOLO 모델(coco_yolo.py, lpr/detector.py)과 동일하게
letterbox 없이 640x640으로 단순 리사이즈한다(레터박스 대비 정확도가 약간 떨어질 수
있으나 원본 학습 파이프라인과의 일치보다 저장소 내 일관성을 우선함).

출력 [1,25200,6]: col0-3=cx,cy,w,h(640 기준 픽셀), col4=objectness, col5=class(fire) 확신도
(YOLOv5 Detect 레이어가 이미 sigmoid 디코드까지 끝낸 값 — 후처리에서 추가 sigmoid 불필요).
"""

from __future__ import annotations

import io

import numpy as np
from PIL import Image

from app.vision.lpr.detector import preprocess
from app.vision.yolo_common import INPUT_SIZE, Box, nms

CONF_THRESH = 0.45
IOU_THRESH = 0.45


def postprocess(raw: np.ndarray, img_w: int, img_h: int) -> list[Box]:
    """raw shape [25200, 6]."""
    scale_x, scale_y = img_w / INPUT_SIZE, img_h / INPUT_SIZE
    scores = raw[:, 4] * raw[:, 5]
    keep_idx = np.where(scores >= CONF_THRESH)[0]
    candidates = []
    for i in keep_idx:
        conf = float(scores[i])
        cx, cy = float(raw[i, 0]) * scale_x, float(raw[i, 1]) * scale_y
        w, h = float(raw[i, 2]) * scale_x, float(raw[i, 3]) * scale_y
        candidates.append(Box(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, conf))
    return nms(candidates, IOU_THRESH)


def detect_fire(jpeg_bytes: bytes) -> list[Box]:
    from app.vision.model_registry import get_registry

    registry = get_registry()
    img = Image.open(io.BytesIO(jpeg_bytes)).convert("RGB")
    inp = preprocess(img)
    input_name = registry.fire_session.get_inputs()[0].name
    raw = registry.fire_session.run(["output"], {input_name: inp})[0][0]  # [1,25200,6] -> [25200,6]
    return postprocess(raw, img.width, img.height)
