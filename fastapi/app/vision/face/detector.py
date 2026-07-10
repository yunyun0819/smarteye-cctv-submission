"""YuNet(face_detection_yunet_2023mar.onnx) 얼굴 검출.

OpenCV FaceDetectorYN의 디코딩 로직을 onnxruntime 위에 직접 구현했다.
출력은 stride 8/16/32 격자별 cls/obj/bbox/kps 12개 텐서이며,
score = sqrt(cls * obj), 박스는 (col+dx)*stride / exp(dw)*stride로 복원한다.
입력은 BGR 0~255 (blobFromImage 기본과 동일, 정규화 없음).
"""

from __future__ import annotations

import io

import numpy as np
from PIL import Image

from app.vision.yolo_common import Box, nms

INPUT_SIZE = 640
STRIDES = (8, 16, 32)
SCORE_THRESH = 0.6  # opencv 기본 0.9는 CCTV 원거리 얼굴을 놓쳐 완화
IOU_THRESH = 0.3


def decode_yunet(
    outputs: dict[str, np.ndarray], score_thresh: float = SCORE_THRESH, input_size: int = INPUT_SIZE
) -> list[Box]:
    """YuNet 원시 출력 → 640x640 기준 픽셀 Box 목록 (NMS 전). 순수 함수(단위테스트용)."""
    boxes: list[Box] = []
    for s in STRIDES:
        cols = input_size // s
        cls = outputs[f"cls_{s}"][0][:, 0]
        obj = outputs[f"obj_{s}"][0][:, 0]
        bbox = outputs[f"bbox_{s}"][0]
        scores = np.sqrt(np.clip(cls, 0, 1) * np.clip(obj, 0, 1))
        for i in np.where(scores >= score_thresh)[0]:
            row, col = divmod(int(i), cols)
            cx = (col + float(bbox[i, 0])) * s
            cy = (row + float(bbox[i, 1])) * s
            w = float(np.exp(bbox[i, 2])) * s
            h = float(np.exp(bbox[i, 3])) * s
            boxes.append(Box(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, float(scores[i])))
    return boxes


def detect_faces(jpeg_bytes: bytes) -> tuple[list[Box], Image.Image]:
    """JPEG 프레임에서 얼굴 검출. 반환 Box는 원본 이미지 픽셀 좌표."""
    from app.vision.model_registry import get_registry

    registry = get_registry()
    img = Image.open(io.BytesIO(jpeg_bytes)).convert("RGB")
    resized = img.resize((INPUT_SIZE, INPUT_SIZE))
    arr = np.asarray(resized, dtype=np.float32)[:, :, ::-1]  # RGB→BGR, 0~255
    inp = np.ascontiguousarray(arr.transpose(2, 0, 1)[None])

    session = registry.face_det_session
    names = [o.name for o in session.get_outputs()]
    outputs = dict(zip(names, session.run(None, {session.get_inputs()[0].name: inp})))

    raw = decode_yunet(outputs)
    kept = nms(raw, IOU_THRESH)
    sx, sy = img.width / INPUT_SIZE, img.height / INPUT_SIZE
    scaled = [
        Box(b.x1 * sx, b.y1 * sy, b.x2 * sx, b.y2 * sy, b.confidence) for b in kept
    ]
    return scaled, img
