"""VehicleTrackingRunner.java 포팅. 1초 주기, LPR 러너와 독립적으로 동작.

- 입출차(ca_number=1, mode="single") 활성: 가상선 통과 감지 시 그 프레임의 트랙 박스만
  크롭해 LPR을 온디맨드로 호출, 인식 성공 시에만 입출차 기록.
- 불법주차(ca_number=4) 활성: zone(폴리곤) 밖에서 thresholdSeconds 이상 체류 시 1회 이벤트 발행.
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
from app.services.vehicle_entry import record_and_notify
from app.vision import geometry
from app.vision.annotate import DrawBox, annotate_to_data_url
from app.vision.coco_yolo import detect_vehicles
from app.vision.lpr import pipeline as lpr_pipeline
from app.vision.tracker import IouTracker, Track
from app.runners.base import ERROR_THRESHOLD, find_option, mark_camera_error

log = logging.getLogger(__name__)

POLL_INTERVAL_SEC = 1.0


def _crop_to_jpeg(img: Image.Image, box) -> bytes:
    x1, y1 = max(0, int(box.x1)), max(0, int(box.y1))
    x2, y2 = min(img.width, int(box.x2)), min(img.height, int(box.y2))
    if x2 <= x1 or y2 <= y1:
        crop = img
    else:
        crop = img.crop((x1, y1, x2, y2))
    buf = io.BytesIO()
    crop.save(buf, format="JPEG")
    return buf.getvalue()


def _snapshot(img: Image.Image, tracks: list[Track], highlight: Track, label: str) -> str:
    boxes = [
        DrawBox(t.box.x1, t.box.y1, t.box.x2, t.box.y2,
                label if t.id == highlight.id else f"차량 {t.box.confidence:.0%}",
                highlight=t.id == highlight.id)
        for t in tracks
    ]
    return annotate_to_data_url(img, boxes)


async def _check_line_crossing(
    camera_id: int, tracks: list[Track], line_cfg: list, img: Image.Image,
    check_blacklist: bool, check_regular: bool,
) -> None:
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
        status = "entrance" if prev_side < 0 else "exit"
        crop_bytes = _crop_to_jpeg(img, track.box)
        results = await asyncio.to_thread(lpr_pipeline.detect, crop_bytes)
        if results:
            best = results[0]
            label = f"{best.plate_text} {'입차' if status == 'entrance' else '출차'}"
            await record_and_notify(camera_id, best.plate_text, best.confidence, status,
                                    check_blacklist, check_regular,
                                    image_url=_snapshot(img, tracks, track, label))
        else:
            log.info("[VehicleTracking] 카메라 %s 트랙 %s 가상선 통과했으나 번호판 인식 실패 - 기록 생략", camera_id, track.id)


async def _check_illegal_parking(
    camera_id: int, tracks: list[Track], cfg: CaConfig, img: Image.Image
) -> None:
    if not cfg.zone or len(cfg.zone) < 3 or not cfg.thresholdSeconds:
        return
    zone_rel = [(p.x, p.y) for p in cfg.zone if p.x is not None and p.y is not None]

    for track in tracks:
        rel_x = track.center[0] / img.width * 100
        rel_y = track.center[1] / img.height * 100
        inside = geometry.point_in_polygon(rel_x, rel_y, zone_rel)

        if inside:
            track.outside_zone_since = None
            track.notified = False
            continue

        if track.outside_zone_since is None:
            track.outside_zone_since = time.monotonic()
        elif not track.notified and (time.monotonic() - track.outside_zone_since) >= cfg.thresholdSeconds:
            track.notified = True
            await publish_event(camera_id, "ILLEGAL_PARKING_DETECTED", confidence=1.0,
                                image_url=_snapshot(img, tracks, track, "불법주차"))


async def run_vehicle_tracking(
    camera_id: int, rtsp: str, ai_settings: list[CameraAiRow], stop_event: asyncio.Event
) -> None:
    entry_opt = find_option(ai_settings, ca_type=0, ca_number=1)
    illegal_opt = find_option(ai_settings, ca_type=0, ca_number=4)
    regular_opt = find_option(ai_settings, ca_type=0, ca_number=2)
    blacklist_opt = find_option(ai_settings, ca_type=0, ca_number=3)
    check_regular = bool(regular_opt and regular_opt.is_active)
    check_blacklist = bool(blacklist_opt and blacklist_opt.is_active)

    entry_cfg = parse_ca_config(entry_opt.ca_config) if entry_opt and entry_opt.is_active else None
    single_mode_active = bool(entry_cfg and entry_cfg.mode == "single")
    illegal_active = bool(illegal_opt and illegal_opt.is_active)
    if not single_mode_active and not illegal_active:
        return

    tracker = IouTracker()
    consecutive_failures = 0

    while not stop_event.is_set():
        frame = await extract_frame(rtsp)
        if not frame:
            consecutive_failures += 1
            if consecutive_failures >= ERROR_THRESHOLD:
                await mark_camera_error(camera_id, "VehicleTracking")
                consecutive_failures = 0  # ERROR 강제 종료 대신 계속 재시도(자가복구)
            await asyncio.sleep(POLL_INTERVAL_SEC)
            continue

        consecutive_failures = 0
        img = Image.open(io.BytesIO(frame)).convert("RGB")
        boxes = await asyncio.to_thread(detect_vehicles, frame)
        tracks = tracker.update(boxes)

        if single_mode_active:
            await _check_line_crossing(camera_id, tracks, entry_cfg.line, img, check_blacklist, check_regular)
        if illegal_active:
            illegal_cfg = parse_ca_config(illegal_opt.ca_config)
            await _check_illegal_parking(camera_id, tracks, illegal_cfg, img)

        detection_cache.merge_latest(camera_id, [
            detection_cache.make_box(
                t.box, img.width, img.height, f"차량 {t.box.confidence:.0%}", "vehicle",
                alert=bool(t.notified))
            for t in tracks
            if t.missed_frames == 0  # 이번 프레임에 매칭되지 않은 트랙은 제외 (오래된 박스 잔류 방지)
        ], kinds={"vehicle"})

        await asyncio.sleep(POLL_INTERVAL_SEC)
