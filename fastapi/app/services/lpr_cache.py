"""프론트 폴링용 카메라별 최신 LPR 결과 인메모리 캐시 (LprRunner.latestResults 포팅).

이벤트 루프 콜백에서만 접근하므로 별도 락이 필요 없다.
"""

from __future__ import annotations

from app.vision.lpr.pipeline import PlateResult

_latest: dict[int, PlateResult] = {}


def set_latest(camera_id: int, result: PlateResult) -> None:
    _latest[camera_id] = result


def clear_latest(camera_id: int) -> None:
    _latest.pop(camera_id, None)


def all_latest() -> dict[int, PlateResult]:
    return dict(_latest)
