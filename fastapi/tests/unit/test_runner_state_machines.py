"""불법주차/무단침입/카운팅 상태머신 로직 검증. DB/네트워크 호출(publish_event)은 mock으로 대체."""

from __future__ import annotations

from unittest.mock import AsyncMock

import pytest
from PIL import Image

from app.schemas.ca_config import CaConfig, Point
from app.vision.yolo_common import Box

pytestmark = pytest.mark.asyncio

# 러너 판정 함수들이 (스냅샷 첨부를 위해) img_w/img_h 대신 PIL Image를 받도록 변경됨
img = Image.new("RGB", (1000, 1000))


def make_track(track_id: int, cx: float, cy: float, prev=None):
    from app.vision.tracker import Track

    box = Box(cx - 5, cy - 5, cx + 5, cy + 5, 0.9)
    return Track(id=track_id, box=box, center=(cx, cy), prev_center=prev)


async def test_illegal_parking_triggers_after_threshold(monkeypatch):
    import app.runners.vehicle_tracking_runner as mod

    publish_mock = AsyncMock()
    monkeypatch.setattr(mod, "publish_event", publish_mock)
    monkeypatch.setattr(mod.time, "monotonic", lambda: 0.0)

    zone = [Point(x=0, y=0), Point(x=100, y=0), Point(x=100, y=100), Point(x=0, y=100)]
    cfg = CaConfig(zone=zone, thresholdSeconds=10)
    # 트랙 중심이 (500,500) / img(1000,1000) -> 상대좌표 (50,50) -> zone 안 (0~100) -> "구역 안"이므로
    # 불법주차 판정에서는 "밖"이어야 트리거되므로 zone 밖 좌표로 테스트
    track = make_track(1, cx=-500, cy=500)  # 상대좌표 x=-50 -> zone 밖

    tracks = [track]
    await mod._check_illegal_parking(1, tracks, cfg, img)
    assert track.outside_zone_since == 0.0
    publish_mock.assert_not_called()

    monkeypatch.setattr(mod.time, "monotonic", lambda: 15.0)  # 15초 경과 > threshold 10초
    await mod._check_illegal_parking(1, tracks, cfg, img)
    publish_mock.assert_awaited_once()
    assert publish_mock.await_args.args[1] == "ILLEGAL_PARKING_DETECTED"
    assert track.notified is True

    # 이미 notified면 재발행하지 않음
    monkeypatch.setattr(mod.time, "monotonic", lambda: 30.0)
    await mod._check_illegal_parking(1, tracks, cfg, img)
    publish_mock.assert_awaited_once()


async def test_illegal_parking_resets_when_back_inside(monkeypatch):
    import app.runners.vehicle_tracking_runner as mod

    publish_mock = AsyncMock()
    monkeypatch.setattr(mod, "publish_event", publish_mock)
    monkeypatch.setattr(mod.time, "monotonic", lambda: 0.0)

    zone = [Point(x=0, y=0), Point(x=100, y=0), Point(x=100, y=100), Point(x=0, y=100)]
    cfg = CaConfig(zone=zone, thresholdSeconds=10)
    track = make_track(1, cx=-500, cy=500)  # zone 밖

    await mod._check_illegal_parking(1, [track], cfg, img)
    assert track.outside_zone_since is not None

    track.center = (500, 500)  # 상대좌표 (50,50) -> zone 안으로 복귀
    await mod._check_illegal_parking(1, [track], cfg, img)
    assert track.outside_zone_since is None
    assert track.notified is False
    publish_mock.assert_not_called()


async def test_illegal_parking_skipped_without_valid_zone_config():
    import app.runners.vehicle_tracking_runner as mod

    track = make_track(1, cx=-500, cy=500)
    cfg_no_zone = CaConfig(zone=None, thresholdSeconds=10)
    await mod._check_illegal_parking(1, [track], cfg_no_zone, img)
    assert track.outside_zone_since is None  # 설정 불완전 -> 판정 자체를 스킵

    cfg_no_threshold = CaConfig(zone=[Point(x=0, y=0), Point(x=1, y=0), Point(x=1, y=1)], thresholdSeconds=None)
    await mod._check_illegal_parking(1, [track], cfg_no_threshold, img)
    assert track.outside_zone_since is None


async def test_intrusion_triggers_when_inside_zone(monkeypatch):
    import app.runners.entrance_runner as mod

    publish_mock = AsyncMock()
    monkeypatch.setattr(mod, "publish_event", publish_mock)
    monkeypatch.setattr(mod.time, "monotonic", lambda: 0.0)

    zone = [Point(x=0, y=0), Point(x=100, y=0), Point(x=100, y=100), Point(x=0, y=100)]
    cfg = CaConfig(zone=zone, thresholdSeconds=5)
    track = make_track(1, cx=500, cy=500)  # 상대좌표(50,50) -> zone 안 -> 무단침입은 "안" 체류를 잼

    await mod._check_intrusion(1, [track], cfg, img)
    assert track.outside_zone_since == 0.0  # 필드는 재사용되지만 의미상 "체류 시작 시각"
    publish_mock.assert_not_called()

    monkeypatch.setattr(mod.time, "monotonic", lambda: 10.0)
    await mod._check_intrusion(1, [track], cfg, img)
    publish_mock.assert_awaited_once()
    assert publish_mock.await_args.args[1] == "INTRUSION_DETECTED"


async def test_counting_triggers_on_line_crossing_with_direction(monkeypatch):
    import app.runners.entrance_runner as mod

    publish_mock = AsyncMock()
    monkeypatch.setattr(mod, "publish_event", publish_mock)

    from PIL import Image

    img = Image.new("RGB", (1000, 1000))
    line_cfg = [Point(x=50, y=0), Point(x=50, y=100)]  # 화면 세로 중앙을 가로지르는 세로선(x=500px)

    track = make_track(1, cx=600, cy=500, prev=(400, 500))  # 왼쪽(400)->오른쪽(600)으로 선을 통과
    await mod._check_counting(1, [track], line_cfg, img)

    publish_mock.assert_awaited_once()
    event_type = publish_mock.await_args.args[1]
    assert event_type in ("PERSON_ENTRY_DETECTED", "PERSON_EXIT_DETECTED")
    assert track.line_crossed is True


async def test_counting_does_not_fire_twice_for_same_track(monkeypatch):
    import app.runners.entrance_runner as mod

    publish_mock = AsyncMock()
    monkeypatch.setattr(mod, "publish_event", publish_mock)

    from PIL import Image

    img = Image.new("RGB", (1000, 1000))
    line_cfg = [Point(x=50, y=0), Point(x=50, y=100)]
    track = make_track(1, cx=600, cy=500, prev=(400, 500))

    await mod._check_counting(1, [track], line_cfg, img)
    await mod._check_counting(1, [track], line_cfg, img)  # 이미 line_crossed=True -> 스킵
    publish_mock.assert_awaited_once()


async def test_counting_no_crossing_when_same_side(monkeypatch):
    import app.runners.entrance_runner as mod

    publish_mock = AsyncMock()
    monkeypatch.setattr(mod, "publish_event", publish_mock)

    from PIL import Image

    img = Image.new("RGB", (1000, 1000))
    line_cfg = [Point(x=50, y=0), Point(x=50, y=100)]
    track = make_track(1, cx=600, cy=500, prev=(650, 500))  # 둘 다 오른쪽(x>500) -> 통과 아님

    await mod._check_counting(1, [track], line_cfg, img)
    publish_mock.assert_not_called()
