"""고객 카운팅(ca_type=2,ca_number=0)/혼잡도 분석(ca_number=1)/화재·연기 감지(ca_number=3)
러너. 1초 주기. ca_number=2(이상행동 감지)는 별도 담당자가 구현 예정이라 이 러너는
다루지 않는다(has_active_store가 ca_number 2를 조건에서 제외).

- 고객 카운팅: 사람 검출 박스를 매 사이클 detection_cache에 갱신해 화면에 실시간
  표시만 한다(정원 수 자체보다 "현재 몇 명 있는지" 참고용 통계라 이벤트는 미발행).
- 혼잡도 분석: 사람 박스 면적 합 / 프레임 전체 면적을 혼잡 비율(%)로 삼아
  ca_config.thresholdRatio(기본 DEFAULT_CROWD_RATIO) 이상이면 CROWD_DETECTED를
  1회 발행하고, 비율이 다시 임계값 아래로 내려가면 재무장한다(트랙이 아닌 카메라
  단위 상태 — 사람별 개별 이벤트가 아니라 화면 전체의 혼잡 여부이므로).
- 화재/연기 감지: fire_yolov5s.onnx(단일클래스 "fire", vision/fire/detector.py 참고)로
  매 사이클 검출, 검출 시 FIRE_DETECTED 발행. 화재는 한번 나면 계속 감지되는 지속적
  현상이라 트랙 기반 dedup 대신 FIRE_COOLDOWN_SEC 쿨다운으로 재알림을 억제한다.
"""

from __future__ import annotations

import asyncio
import io
import logging
import time

from PIL import Image

from app.runners.base import ERROR_THRESHOLD, find_option, mark_camera_error
from app.schemas.ca_config import parse_ca_config
from app.schemas.camera import CameraAiRow
from app.services import detection_cache
from app.services.event_client import publish_event
from app.services.frame_extractor import extract_frame
from app.vision.annotate import DrawBox, annotate_to_data_url
from app.vision.coco_yolo import detect_persons
from app.vision.fire.detector import detect_fire
from app.vision.yolo_common import Box

log = logging.getLogger(__name__)

POLL_INTERVAL_SEC = 1.0
DEFAULT_CROWD_RATIO = 60.0  # ca_config.thresholdRatio 미설정 시 기본 임계값(%)
FIRE_COOLDOWN_SEC = 30.0


def _snapshot(img: Image.Image, boxes: list[Box], highlight_idx: int | None,
              highlight_label: str, other_label: str) -> str:
    draw_boxes = [
        DrawBox(b.x1, b.y1, b.x2, b.y2,
                highlight_label if i == highlight_idx else f"{other_label} {b.confidence:.0%}",
                highlight=i == highlight_idx)
        for i, b in enumerate(boxes)
    ]
    return annotate_to_data_url(img, draw_boxes)


async def run_store(
    camera_id: int, rtsp: str, ai_settings: list[CameraAiRow], stop_event: asyncio.Event
) -> None:
    count_opt = find_option(ai_settings, ca_type=2, ca_number=0)
    crowd_opt = find_option(ai_settings, ca_type=2, ca_number=1)
    fire_opt = find_option(ai_settings, ca_type=2, ca_number=3)
    count_active = bool(count_opt and count_opt.is_active)
    crowd_active = bool(crowd_opt and crowd_opt.is_active)
    fire_active = bool(fire_opt and fire_opt.is_active)
    if not count_active and not crowd_active and not fire_active:
        return

    crowd_over_threshold = False
    fire_last_notified = 0.0
    consecutive_failures = 0

    while not stop_event.is_set():
        frame = await extract_frame(rtsp)
        if not frame:
            consecutive_failures += 1
            if consecutive_failures >= ERROR_THRESHOLD:
                await mark_camera_error(camera_id, "Store")
                consecutive_failures = 0  # ERROR 강제 종료 대신 계속 재시도(자가복구)
            await asyncio.sleep(POLL_INTERVAL_SEC)
            continue

        consecutive_failures = 0
        img = Image.open(io.BytesIO(frame)).convert("RGB")
        overlay: list[detection_cache.OverlayBox] = []

        if count_active or crowd_active:
            person_boxes = await asyncio.to_thread(detect_persons, frame)

            if crowd_active:
                crowd_cfg = parse_ca_config(crowd_opt.ca_config)
                threshold = crowd_cfg.thresholdRatio or DEFAULT_CROWD_RATIO
                frame_area = max(1.0, img.width * img.height)
                occupied_ratio = sum(b.area for b in person_boxes) / frame_area * 100

                if occupied_ratio >= threshold:
                    if not crowd_over_threshold:
                        crowd_over_threshold = True
                        snapshot = _snapshot(img, person_boxes, None, "", "사람")
                        await publish_event(camera_id, "CROWD_DETECTED",
                                            confidence=min(1.0, occupied_ratio / 100),
                                            image_url=snapshot)
                else:
                    crowd_over_threshold = False

            overlay.extend(
                detection_cache.make_box(b, img.width, img.height, f"사람 {b.confidence:.0%}", "person",
                                         alert=crowd_over_threshold)
                for b in person_boxes
            )

        if fire_active:
            fire_boxes = await asyncio.to_thread(detect_fire, frame)
            if fire_boxes and time.monotonic() - fire_last_notified >= FIRE_COOLDOWN_SEC:
                fire_last_notified = time.monotonic()
                snapshot = _snapshot(img, fire_boxes, 0, "화재/연기 감지", "화재")
                await publish_event(camera_id, "FIRE_DETECTED",
                                    confidence=fire_boxes[0].confidence, image_url=snapshot)
            overlay.extend(
                detection_cache.make_box(b, img.width, img.height, f"화재/연기 {b.confidence:.0%}", "fire",
                                         alert=True)
                for b in fire_boxes
            )

        owned_kinds: set[str] = set()
        if count_active or crowd_active:
            owned_kinds.add("person")
        if fire_active:
            owned_kinds.add("fire")
        detection_cache.merge_latest(camera_id, overlay, kinds=owned_kinds)
        await asyncio.sleep(POLL_INTERVAL_SEC)
