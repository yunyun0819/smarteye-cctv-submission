"""YOLO 계열 공용 박스/NMS 유틸 (LPR 검출, 차량/사람 검출 공용)."""

from __future__ import annotations

from dataclasses import dataclass

INPUT_SIZE = 640


@dataclass(frozen=True)
class Box:
    x1: float
    y1: float
    x2: float
    y2: float
    confidence: float
    class_id: int = -1

    @property
    def center(self) -> tuple[float, float]:
        return ((self.x1 + self.x2) / 2.0, (self.y1 + self.y2) / 2.0)

    @property
    def area(self) -> float:
        return max(0.0, self.x2 - self.x1) * max(0.0, self.y2 - self.y1)


def iou(a: Box, b: Box) -> float:
    ix1, iy1 = max(a.x1, b.x1), max(a.y1, b.y1)
    ix2, iy2 = min(a.x2, b.x2), min(a.y2, b.y2)
    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
    return inter / (a.area + b.area - inter + 1e-6)


def nms(boxes: list[Box], iou_thresh: float) -> list[Box]:
    """conf 내림차순 정렬 후 greedy 억제 (springboot의 nms()와 동일 로직)."""
    ordered = sorted(boxes, key=lambda b: b.confidence, reverse=True)
    suppressed = [False] * len(ordered)
    kept: list[Box] = []
    for i, bi in enumerate(ordered):
        if suppressed[i]:
            continue
        kept.append(bi)
        for j in range(i + 1, len(ordered)):
            if not suppressed[j] and iou(bi, ordered[j]) > iou_thresh:
                suppressed[j] = True
    return kept
