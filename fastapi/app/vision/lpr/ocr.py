"""PaddleOCR(CRNN/CTC) 인식 (PaddleOcrRunner.java 포팅).

모델: paddle_ocr_rec.onnx, 입력 [1,3,48,W](W는 가변, 원본 crop 종횡비 유지), 정규화 [-1,1].
디코딩 결과는 자모 분해 상태이므로 NFC 정규화가 반드시 필요하다 (안 하면 한글이 깨짐).
"""

from __future__ import annotations

import math
import unicodedata

import numpy as np
from PIL import Image

IMG_H = 48


def preprocess_crop(crop: Image.Image, resized_w: int) -> np.ndarray:
    resized = crop.convert("RGB").resize((resized_w, IMG_H), Image.BILINEAR)
    arr = (np.asarray(resized, dtype=np.float32) / 255.0 - 0.5) / 0.5  # [-1, 1]
    return arr.transpose(2, 0, 1)[None, ...]  # [1,3,48,W]


def ctc_greedy_decode(timesteps: np.ndarray, char_dict: list[str]) -> str:
    """표준 CTC greedy decode: blank(index 0) 제거 + 연속 중복 제거, 이후 NFC 정규화."""
    idxs = timesteps.argmax(axis=1)  # [seq_len]
    chars: list[str] = []
    prev = -1
    for raw_idx in idxs:
        idx = int(raw_idx)
        if idx != 0 and idx != prev and idx < len(char_dict):
            chars.append(char_dict[idx])
        prev = idx
    decoded = "".join(chars)
    return unicodedata.normalize("NFC", decoded)


def recognize(crop: Image.Image) -> str:
    from app.vision.model_registry import get_registry

    registry = get_registry()
    resized_w = max(1, math.ceil(IMG_H * crop.width / crop.height))
    inp = preprocess_crop(crop, resized_w)
    input_name = registry.ocr_session.get_inputs()[0].name
    raw = registry.ocr_session.run(None, {input_name: inp})[0][0]  # [1,seqLen,numClasses] -> [seqLen,numClasses]
    return ctc_greedy_decode(raw, registry.char_dict)
