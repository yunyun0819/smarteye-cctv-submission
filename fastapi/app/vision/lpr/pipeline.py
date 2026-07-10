"""LPR 오케스트레이션 (LprDetector.detect() 대응): 검출 -> crop -> OCR -> 정규식 검증."""

from __future__ import annotations

from dataclasses import dataclass

from app.vision.lpr.detector import crop_safe, detect_plate_boxes
from app.vision.lpr.ocr import recognize
from app.vision.lpr.plate_text import extract_korean_plate


@dataclass(frozen=True)
class PlateResult:
    plate_text: str
    confidence: float
    # 원본 프레임 픽셀 기준 번호판 박스(x1,y1,x2,y2)와 프레임 크기 — 오버레이/스냅샷용
    box: tuple[float, float, float, float] | None = None
    img_size: tuple[int, int] | None = None  # (width, height)


def detect(jpeg_bytes: bytes) -> list[PlateResult]:
    boxes, img = detect_plate_boxes(jpeg_bytes)
    results: list[PlateResult] = []
    for box in boxes:
        crop = crop_safe(img, int(box.x1), int(box.y1), int(box.x2), int(box.y2))
        raw_text = recognize(crop)
        plate = extract_korean_plate(raw_text)
        if plate:
            results.append(PlateResult(plate, box.confidence,
                                       box=(box.x1, box.y1, box.x2, box.y2),
                                       img_size=(img.width, img.height)))
    return results  # nms가 conf 내림차순 유지 -> results[0]이 최고 신뢰도
