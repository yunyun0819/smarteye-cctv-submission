"""EntranceRunner.java 포팅. 1초 주기.

- 카운팅(ca_number=0) 활성: 가상선 통과 시 즉시 PERSON_ENTRY/EXIT_DETECTED 이벤트 발행
  (번호판 조회 없음, VehicleTrackingRunner의 가상선 로직과 대칭이나 이벤트만 다름).
- 무단침입(ca_number=3) 활성: zone **안**에서 thresholdSeconds 이상 체류 시 1회
  INTRUSION_DETECTED 발행 (불법주차의 "밖" 조건을 반전).
- 매 사이클 detection_cache 갱신(CCTV 오버레이), 이벤트 발행 시 주석 스냅샷 첨부.
"""

from __future__ import annotations

import asyncio
import io
import logging
import time

from PIL import Image

from app.schemas.ca_config import CaConfig, parse_ca_config
from app.schemas.camera import CameraAiRow
from app.services import detection_cache
from app.services.event_client import publish_event
from app.services.frame_extractor import extract_frame
from app.vision import geometry
from app.vision.annotate import DrawBox, annotate_to_data_url
from app.vision.coco_yolo import detect_persons
from app.vision.tracker import IouTracker, Track
from app.runners.base import ERROR_THRESHOLD, find_option, mark_camera_error

log = logging.getLogger(__name__)

POLL_INTERVAL_SEC = 1.0


def _snapshot(img: Image.Image, tracks: list[Track], highlight: Track, label: str) -> str:
    boxes = [
        DrawBox(t.box.x1, t.box.y1, t.box.x2, t.box.y2,
                label if t.id == highlight.id else f"사람 {t.box.confidence:.0%}",
                highlight=t.id == highlight.id)
        for t in tracks
    ]
    return annotate_to_data_url(img, boxes)


async def _check_counting(camera_id: int, tracks: list[Track], line_cfg: list, img: Image.Image) -> None:
    line_px = geometry.line_points_px(line_cfg, img.width, img.height)
    if line_px is None:
        return
    ax, ay, bx, by = line_px

    for track in tracks:
        if track.line_crossed or track.prev_center is None:
            continue
        prev_side = geometry.side_of_line(track.prev_center[0], track.prev_center[1], ax, ay, bx, by)
        curr_side = geometry.side_of_line(track.center[0], track.center[1], ax, ay, bx, by)
        if prev_side == 0 or curr_side == 0 or prev_side == curr_side:
            continue

        track.line_crossed = True
        event_type = "PERSON_ENTRY_DETECTED" if prev_side < 0 else "PERSON_EXIT_DETECTED"
        label = "입장" if prev_side < 0 else "퇴장"
        await publish_event(camera_id, event_type, confidence=1.0,
                            image_url=_snapshot(img, tracks, track, label))


async def _check_intrusion(
    camera_id: int, tracks: list[Track], cfg: CaConfig, img: Image.Image
) -> None:
    if not cfg.zone or len(cfg.zone) < 3 or not cfg.thresholdSeconds:
        return
    zone_rel = [(p.x, p.y) for p in cfg.zone if p.x is not None and p.y is not None]

    for track in tracks:
        rel_x = track.center[0] / img.width * 100
        rel_y = track.center[1] / img.height * 100
        inside = geometry.point_in_polygon(rel_x, rel_y, zone_rel)

        if not inside:
            track.outside_zone_since = None  # 무단침입은 "구역 안" 체류를 재므로 밖으로 나가면 리셋
            track.notified = False
            continue

        if track.outside_zone_since is None:
            track.outside_zone_since = time.monotonic()
        elif not track.notified and (time.monotonic() - track.outside_zone_since) >= cfg.thresholdSeconds:
            track.notified = True
            await publish_event(camera_id, "INTRUSION_DETECTED", confidence=1.0,
                                image_url=_snapshot(img, tracks, track, "무단침입"))


async def run_entrance(
    camera_id: int, rtsp: str, ai_settings: list[CameraAiRow], stop_event: asyncio.Event
) -> None:
    count_opt = find_option(ai_settings, ca_type=1, ca_number=0)
    intrusion_opt = find_option(ai_settings, ca_type=1, ca_number=3)
    count_active = bool(count_opt and count_opt.is_active)
    intrusion_active = bool(intrusion_opt and intrusion_opt.is_active)
    if not count_active and not intrusion_active:
        return

    tracker = IouTracker()
    consecutive_failures = 0

    while not stop_event.is_set():
        frame = await extract_frame(rtsp)
        if not frame:
            consecutive_failures += 1
            if consecutive_failures >= ERROR_THRESHOLD:
                await mark_camera_error(camera_id, "Entrance")
                consecutive_failures = 0  # ERROR 강제 종료 대신 계속 재시도(자가복구)
            await asyncio.sleep(POLL_INTERVAL_SEC)
            continue

        consecutive_failures = 0
        img = Image.open(io.BytesIO(frame)).convert("RGB")
        boxes = await asyncio.to_thread(detect_persons, frame)
        tracks = tracker.update(boxes)

        if count_active:
            count_cfg = parse_ca_config(count_opt.ca_config)
            await _check_counting(camera_id, tracks, count_cfg.line, img)
        if intrusion_active:
            intrusion_cfg = parse_ca_config(intrusion_opt.ca_config)
            await _check_intrusion(camera_id, tracks, intrusion_cfg, img)

        detection_cache.merge_latest(camera_id, [
            detection_cache.make_box(
                t.box, img.width, img.height, f"사람 {t.box.confidence:.0%}", "person",
                alert=bool(t.notified))
            for t in tracks
            if t.missed_frames == 0  # 이번 프레임에 매칭되지 않은 트랙은 제외 (오래된 박스 잔류 방지)
        ], kinds={"person"})

        await asyncio.sleep(POLL_INTERVAL_SEC)
