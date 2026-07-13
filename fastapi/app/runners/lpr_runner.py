"""LprRunner.java 포팅. 2초 주기 폴링.

ca_number=0(LPR) 또는 1(입출차) 활성일 때 동작. entry_log(ca_number=1)가 켜져있으면
mode="pairing"일 때만 이 러너가 방향을 즉시 확정해서 처리하고, mode="single"(가상선)이면
스킵한다 (VehicleTrackingRunner가 담당).
"""

from __future__ import annotations

import asyncio
import io
import logging
import time

from PIL import Image

from app.schemas.camera import CameraAiRow
from app.schemas.ca_config import parse_ca_config
from app.services import detection_cache, lpr_cache
from app.services.frame_extractor import extract_frame
from app.services.vehicle_entry import record_and_notify
from app.vision.annotate import DrawBox, annotate_to_data_url
from app.vision.lpr import pipeline as lpr_pipeline
from app.vision.yolo_common import Box
from app.runners.base import ERROR_THRESHOLD, find_option, mark_camera_error

log = logging.getLogger(__name__)

POLL_INTERVAL_SEC = 2.0

# 페어링 모드 중복 기록 방지 쿨다운 — 같은 번호판이 카메라 앞에 계속 서 있어도
# (plate, status) 조합당 이 시간 안에는 입출차를 다시 기록하지 않는다.
PAIRING_DEDUP_SEC = 60.0


def _plate_overlay(results: list[lpr_pipeline.PlateResult]) -> list[detection_cache.OverlayBox]:
    boxes = []
    for r in results:
        if r.box is None or r.img_size is None:
            continue
        w, h = r.img_size
        boxes.append(detection_cache.make_box(Box(*r.box, r.confidence), w, h, r.plate_text, "plate"))
    return boxes


def _plate_snapshot(frame: bytes, result: lpr_pipeline.PlateResult, label: str) -> str | None:
    if result.box is None:
        return None
    img = Image.open(io.BytesIO(frame)).convert("RGB")
    x1, y1, x2, y2 = result.box
    return annotate_to_data_url(img, [DrawBox(x1, y1, x2, y2, label, highlight=True)])


async def run_lpr(camera_id: int, rtsp: str, ai_settings: list[CameraAiRow], stop_event: asyncio.Event) -> None:
    lpr_opt = find_option(ai_settings, ca_type=0, ca_number=0)
    entry_opt = find_option(ai_settings, ca_type=0, ca_number=1)
    regular_opt = find_option(ai_settings, ca_type=0, ca_number=2)
    blacklist_opt = find_option(ai_settings, ca_type=0, ca_number=3)
    lpr_active = bool(lpr_opt and lpr_opt.is_active)
    entry_active = bool(entry_opt and entry_opt.is_active)
    check_regular = bool(regular_opt and regular_opt.is_active)
    check_blacklist = bool(blacklist_opt and blacklist_opt.is_active)
    if not lpr_active and not entry_active:
        return

    last_saved_plate: str | None = None
    last_pairing_at: dict[tuple[str, str], float] = {}  # (plate, status) -> 마지막 기록 시각
    consecutive_failures = 0

    while not stop_event.is_set():
        frame = await extract_frame(rtsp)
        if frame:
            consecutive_failures = 0
            results = await asyncio.to_thread(lpr_pipeline.detect, frame)
            if results:
                best = results[0]
                lpr_cache.set_latest(camera_id, best)
                detection_cache.merge_latest(camera_id, _plate_overlay(results), kinds={"plate"})

                if entry_active:
                    cfg = parse_ca_config(entry_opt.ca_config)
                    if cfg.mode == "pairing":
                        status = "exit" if cfg.direction == "exit" else "entrance"
                        dedup_key = (best.plate_text, status)
                        now = time.monotonic()
                        last_at = last_pairing_at.get(dedup_key)
                        if last_at is None or now - last_at >= PAIRING_DEDUP_SEC:
                            if len(last_pairing_at) > 256:  # 장시간 실행 시 만료 항목 정리
                                last_pairing_at = {k: t for k, t in last_pairing_at.items()
                                                   if now - t < PAIRING_DEDUP_SEC}
                            last_pairing_at[dedup_key] = now
                            label = f"{best.plate_text} {'출차' if status == 'exit' else '입차'}"
                            # 출차 방향 카메라는 짝 입차 카메라에 매칭되는 입차 기록이 있어야 출차로 확정한다.
                            await record_and_notify(camera_id, best.plate_text, best.confidence, status,
                                                    check_blacklist, check_regular,
                                                    image_url=_plate_snapshot(frame, best, label),
                                                    verify_pairing=True)
                    # mode == "single" -> VehicleTrackingRunner가 담당하므로 스킵
                elif lpr_active and best.plate_text != last_saved_plate:
                    last_saved_plate = best.plate_text
                    await record_and_notify(camera_id, best.plate_text, best.confidence, "detected",
                                            check_blacklist, check_regular)
            else:
                lpr_cache.clear_latest(camera_id)
                detection_cache.merge_latest(camera_id, [], kinds={"plate"})
                last_saved_plate = None
        else:
            consecutive_failures += 1
            if consecutive_failures >= ERROR_THRESHOLD:
                await mark_camera_error(camera_id, "LPR")
                consecutive_failures = 0  # ERROR 강제 종료 대신 계속 재시도(자가복구)

        await asyncio.sleep(POLL_INTERVAL_SEC)
