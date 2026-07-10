"""SFace(face_recognition_sface_2021dec.onnx) 얼굴 임베딩 + 코사인 매칭.

opencv_zoo sface 데모와 동일 전처리: BGR 0~255, 112x112, 정규화 없음.
랜드마크 정렬(alignCrop)은 생략한 단순 크롭 방식이라 정확도는 다소 낮다
(실기기 튜닝 시 임계값 조정 여지 — COSINE_THRESHOLD 참고).
출력은 128차원 임베딩, 매칭은 코사인 유사도.
"""

from __future__ import annotations

import numpy as np
from PIL import Image

from app.vision.face.mask import crop_face
from app.vision.yolo_common import Box

INPUT_SIZE = 112
COSINE_THRESHOLD = 0.363  # opencv_zoo SFace 권장 임계값


def embed_face(img: Image.Image, box: Box) -> np.ndarray:
    from app.vision.model_registry import get_registry

    registry = get_registry()
    crop = crop_face(img, box).resize((INPUT_SIZE, INPUT_SIZE))
    arr = np.asarray(crop, dtype=np.float32)[:, :, ::-1]  # RGB→BGR, 0~255
    inp = np.ascontiguousarray(arr.transpose(2, 0, 1)[None])

    session = registry.face_rec_session
    emb = session.run(None, {session.get_inputs()[0].name: inp})[0][0]
    return emb.astype(np.float32)


def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    if denom == 0.0:
        return 0.0
    return float(np.dot(a, b) / denom)


def best_match(
    emb: np.ndarray,
    registered: list[tuple[str, np.ndarray]],
    threshold: float = COSINE_THRESHOLD,
) -> tuple[str, float] | None:
    """등록 임베딩 목록에서 최고 코사인 유사도 매칭. 임계값 미만이면 None(미등록)."""
    best: tuple[str, float] | None = None
    for name, reg_emb in registered:
        score = cosine_similarity(emb, reg_emb)
        if best is None or score > best[1]:
            best = (name, score)
    if best is None or best[1] < threshold:
        return None
    return best
