"""침입 감지(ca_type=3,ca_number=0)/배회 감지(ca_number=1)/야간강화모드(ca_number=2)
러너. 1초 주기. ca_number=3(낙상 감지)는 별도 담당자가 app/fall_detection/으로 독립
구현 중이라 이 러너는 다루지 않는다(has_active_perimeter가 ca_number 3을 조건에서 제외).

- 침입/배회: entrance_runner의 무단침입 로직(zone 안 체류시간)과 동일한 알고리즘을
  재사용하되, 두 옵션이 같은 카메라에서 동시에 켜질 수 있어 트랙별로 독립된 두 벌의
  상태(zone/thresholdSeconds가 각자 다른 ca_config)를 유지한다. Track 공용 필드
  (outside_zone_since/notified)는 한 벌뿐이라 재사용할 수 없으므로, 이 러너 안에서
  track id별 dict(intrusion_state/loitering_state)로 따로 관리한다. 배회는 침입과
  같은 zone 재사용 + 임계값(thresholdSeconds)만 다르게(통상 더 길게) 잡는 것을
  전제로 한 1차 구현 — 별도의 이동 패턴(왕복/서성임) 분석은 하지 않는다.
- 야간강화모드: 사용자의 전역 알림설정(NIGHT_MODE, Settings.jsx "야간(22시~06시) 강화
  감지")이 켜져 있고 이 옵션이 활성화된 카메라에 한해, 22시~06시 사이에는 사람 검출
  confidence 임계값을 낮춰(coco_yolo.detect_persons(conf_thresh=...)) 저조도 상황의
  검출 누락을 줄인다. 별도 이벤트를 발행하지 않는 침입/배회 검출 감도 조정 모듈이다.
"""

from __future__ import annotations

import asyncio
import io
import logging
import time
from datetime import datetime

from PIL import Image

from app.core.db import engine
from app.repositories import camera_repo, notification_repo
from app.runners.base import ERROR_THRESHOLD, find_option, mark_camera_error
from app.schemas.ca_config import CaConfig, parse_ca_config
from app.schemas.camera import CameraAiRow
from app.services import detection_cache
from app.services.event_client import publish_event
from app.services.frame_extractor import extract_frame
from app.vision import geometry
from app.vision.annotate import DrawBox, annotate_to_data_url
from app.vision.coco_yolo import CONF_THRESH as DEFAULT_PERSON_CONF_THRESH
from app.vision.coco_yolo import detect_persons
from app.vision.tracker import IouTracker, Track

log = logging.getLogger(__name__)

POLL_INTERVAL_SEC = 1.0
NIGHT_MODE_RELOAD_SEC = 30.0
NIGHT_CONF_THRESH = 0.25  # 야간강화 시 사람 검출 confidence 임계값(기본보다 낮춰 민감도↑)
NIGHT_START_HOUR = 22
NIGHT_END_HOUR = 6

# track id -> (zone 진입 시각(monotonic) | None, 이미 알림 발행했는지)
DwellState = dict[int, tuple[float | None, bool]]


def _is_night_hours(now: datetime | None = None) -> bool:
    hour = (now or datetime.now()).hour
    return hour >= NIGHT_START_HOUR or hour < NIGHT_END_HOUR


def _snapshot(img: Image.Image, tracks: list[Track], highlight: Track, label: str) -> str:
    boxes = [
        DrawBox(t.box.x1, t.box.y1, t.box.x2, t.box.y2,
                label if t.id == highlight.id else f"사람 {t.box.confidence:.0%}",
                highlight=t.id == highlight.id)
        for t in tracks
    ]
    return annotate_to_data_url(img, boxes)


async def _check_zone_dwell(
    camera_id: int, tracks: list[Track], cfg: CaConfig, img: Image.Image,
    state: DwellState, event_type: str, label: str,
) -> None:
    """zone 안 체류시간이 thresholdSeconds를 넘으면 1회 이벤트 발행 (침입/배회 공용)."""
    if not cfg.zone or len(cfg.zone) < 3 or not cfg.thresholdSeconds:
        return
    zone_rel = [(p.x, p.y) for p in cfg.zone if p.x is not None and p.y is not None]

    live_ids = {t.id for t in tracks}
    for dead in [tid for tid in state if tid not in live_ids]:
        del state[dead]

    for track in tracks:
        rel_x = track.center[0] / img.width * 100
        rel_y = track.center[1] / img.height * 100
        inside = geometry.point_in_polygon(rel_x, rel_y, zone_rel)
        since, notified = state.get(track.id, (None, False))

        if not inside:
            state[track.id] = (None, False)
            continue

        if since is None:
            state[track.id] = (time.monotonic(), False)
        elif not notified and (time.monotonic() - since) >= cfg.thresholdSeconds:
            state[track.id] = (since, True)
            await publish_event(camera_id, event_type, confidence=1.0,
                                image_url=_snapshot(img, tracks, track, label))


async def run_perimeter(
    camera_id: int, rtsp: str, ai_settings: list[CameraAiRow], stop_event: asyncio.Event
) -> None:
    intrusion_opt = find_option(ai_settings, ca_type=3, ca_number=0)
    loitering_opt = find_option(ai_settings, ca_type=3, ca_number=1)
    night_opt = find_option(ai_settings, ca_type=3, ca_number=2)
    intrusion_active = bool(intrusion_opt and intrusion_opt.is_active)
    loitering_active = bool(loitering_opt and loitering_opt.is_active)
    night_active = bool(night_opt and night_opt.is_active)
    if not intrusion_active and not loitering_active:
        return

    def _camera_uid() -> str | None:
        with engine.connect() as conn:
            cam = camera_repo.select_camera_by_id(conn, camera_id)
        return cam.u_id if cam else None

    def _night_mode_enabled(u_id: str) -> bool:
        with engine.connect() as conn:
            return notification_repo.select_night_mode_enabled(conn, u_id)

    u_id = await asyncio.to_thread(_camera_uid)
    if u_id is None:
        log.warning("[Perimeter] 카메라 %s 조회 실패로 러너 종료", camera_id)
        return

    tracker = IouTracker()
    intrusion_state: DwellState = {}
    loitering_state: DwellState = {}
    night_mode_enabled = False
    night_mode_loaded_at = 0.0
    consecutive_failures = 0

    while not stop_event.is_set():
        frame = await extract_frame(rtsp)
        if not frame:
            consecutive_failures += 1
            if consecutive_failures >= ERROR_THRESHOLD:
                await mark_camera_error(camera_id, "Perimeter")
                consecutive_failures = 0  # ERROR 강제 종료 대신 계속 재시도(자가복구)
            await asyncio.sleep(POLL_INTERVAL_SEC)
            continue

        consecutive_failures = 0

        if night_active and time.monotonic() - night_mode_loaded_at >= NIGHT_MODE_RELOAD_SEC:
            night_mode_enabled = await asyncio.to_thread(_night_mode_enabled, u_id)
            night_mode_loaded_at = time.monotonic()

        conf_thresh = (
            NIGHT_CONF_THRESH if night_active and night_mode_enabled and _is_night_hours()
            else DEFAULT_PERSON_CONF_THRESH
        )

        img = Image.open(io.BytesIO(frame)).convert("RGB")
        boxes = await asyncio.to_thread(detect_persons, frame, conf_thresh)
        tracks = tracker.update(boxes)

        if intrusion_active:
            intrusion_cfg = parse_ca_config(intrusion_opt.ca_config)
            await _check_zone_dwell(camera_id, tracks, intrusion_cfg, img,
                                    intrusion_state, "INTRUSION_DETECTED", "무단침입")
        if loitering_active:
            loitering_cfg = parse_ca_config(loitering_opt.ca_config)
            await _check_zone_dwell(camera_id, tracks, loitering_cfg, img,
                                    loitering_state, "LOITERING_DETECTED", "배회")

        alerted_ids = {tid for tid, (_, notified) in intrusion_state.items() if notified}
        alerted_ids |= {tid for tid, (_, notified) in loitering_state.items() if notified}

        detection_cache.merge_latest(camera_id, [
            detection_cache.make_box(
                t.box, img.width, img.height, f"사람 {t.box.confidence:.0%}", "person",
                alert=t.id in alerted_ids)
            for t in tracks
            if t.missed_frames == 0  # 이번 프레임에 매칭되지 않은 트랙은 제외 (오래된 박스 잔류 방지)
        ], kinds={"person"})

        await asyncio.sleep(POLL_INTERVAL_SEC)
