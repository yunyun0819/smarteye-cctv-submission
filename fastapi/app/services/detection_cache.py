"""프론트 폴링용 카메라별 최신 AI 검출 결과 인메모리 캐시 (lpr_cache와 동일 패턴).

모든 러너(차량/사람/번호판/얼굴)가 매 사이클 갱신하고, 프론트는
GET /ai/detections/latest(Spring 프록시: /api/cameras/detections/latest)를 폴링해
CCTV 타일 위에 박스를 오버레이한다. 박스 좌표는 프레임 크기 기준 백분율(0~100)로
저장해 프론트가 원본 해상도를 몰라도 그대로 그릴 수 있다.

이벤트 루프 콜백에서만 접근하므로 별도 락이 필요 없다.
"""

from __future__ import annotations

import time
from typing import TypedDict

# 러너가 죽거나 카메라가 꺼졌을 때 오버레이가 화면에 남지 않도록 하는 유효시간
STALE_AFTER_SEC = 5.0


class OverlayBox(TypedDict):
    x: float  # 좌상단 x (%)
    y: float  # 좌상단 y (%)
    w: float  # 너비 (%)
    h: float  # 높이 (%)
    label: str  # 표시 라벨 (예: "차량 92%", "홍길동", "마스크 미착용")
    kind: str  # vehicle | person | plate | face — 프론트 색상 구분용
    alert: bool  # 이벤트성(침입/미등록/미착용 등) 강조 여부


class CameraDetections(TypedDict):
    boxes: list[OverlayBox]
    ts: float  # epoch seconds


_latest: dict[int, CameraDetections] = {}


def make_box(
    box, img_w: int, img_h: int, label: str, kind: str, alert: bool = False
) -> OverlayBox:
    """yolo_common.Box(픽셀) → 백분율 OverlayBox 변환 헬퍼."""
    return OverlayBox(
        x=max(0.0, box.x1 / img_w * 100),
        y=max(0.0, box.y1 / img_h * 100),
        w=min(100.0, (box.x2 - box.x1) / img_w * 100),
        h=min(100.0, (box.y2 - box.y1) / img_h * 100),
        label=label,
        kind=kind,
        alert=alert,
    )


def set_latest(camera_id: int, boxes: list[OverlayBox]) -> None:
    _latest[camera_id] = CameraDetections(boxes=boxes, ts=time.time())


def merge_latest(camera_id: int, boxes: list[OverlayBox], kinds: set[str] | None = None) -> None:
    """같은 카메라에 러너 여러 개가 동시에 뜰 때(예: LPR + VehicleTracking) 서로의
    박스를 지우지 않도록, 최근(STALE_AFTER_SEC 이내) 항목 중 다른 kind는 유지한다.

    kinds: 이번 사이클에 이 호출이 "책임지는" kind 집합. 검출이 0건이라 boxes가
    비어 있어도 해당 kind의 이전 박스는 갱신 대상이므로 지워야 한다 - boxes에서
    kind를 역추론하면(생략 시) 검출 0건일 때 아무 kind도 지워지지 않아 이전 프레임
    박스가 화면에 계속 남는 버그가 생기므로 호출자가 명시적으로 넘긴다."""
    prev = _latest.get(camera_id)
    owned_kinds = kinds if kinds is not None else {b["kind"] for b in boxes}
    kept: list[OverlayBox] = []
    if prev and time.time() - prev["ts"] < STALE_AFTER_SEC:
        kept = [b for b in prev["boxes"] if b["kind"] not in owned_kinds]
    set_latest(camera_id, kept + boxes)


def clear_latest(camera_id: int) -> None:
    _latest.pop(camera_id, None)


def all_latest() -> dict[int, CameraDetections]:
    """유효시간이 지난 항목은 제외하고 반환."""
    now = time.time()
    return {cid: det for cid, det in _latest.items() if now - det["ts"] < STALE_AFTER_SEC}
