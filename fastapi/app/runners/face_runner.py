"""안면 인식(ca_type=1, ca_number=1) / 마스크 착용 감지(ca_number=2) 러너. 2초 주기.

- YuNet으로 얼굴 검출 → IOU 트래커로 동일 인물 추적 (트랙당 1회만 판정해 중복 이벤트 방지).
- 안면 인식: SFace 임베딩 → 등록 인물(camera_registered_face, READY)과 코사인 매칭.
  미등록 인물이면 UNREGISTERED_FACE_DETECTED 발행.
- 마스크: sbd_mask 분류. 미착용이면 NO_MASK_DETECTED 발행.
- 매 사이클 detection_cache 갱신(CCTV 오버레이), 이벤트 발행 시 주석 스냅샷 첨부.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from dataclasses import dataclass, field

import numpy as np

from app.core.db import engine
from app.repositories import camera_repo, face_repo
from app.runners.base import ERROR_THRESHOLD, find_option, mark_camera_error
from app.schemas.camera import CameraAiRow
from app.services import detection_cache
from app.services.event_client import publish_event
from app.services.frame_extractor import extract_frame
from app.vision.annotate import DrawBox, annotate_to_data_url
from app.vision.face.detector import detect_faces
from app.vision.face.embedding import best_match, embed_face
from app.vision.face.mask import classify_mask
from app.vision.tracker import IouTracker, Track

log = logging.getLogger(__name__)

POLL_INTERVAL_SEC = 2.0
REGISTERED_RELOAD_SEC = 30.0


@dataclass
class FaceState:
    """트랙(=한 사람)별 판정 결과. 트랙이 살아있는 동안 1회씩만 판정한다."""
    name: str | None = None
    face_checked: bool = False
    face_notified: bool = False
    masked: bool | None = None
    mask_prob: float = 0.0
    mask_notified: bool = False


@dataclass
class RegisteredFaces:
    loaded_at: float = 0.0
    entries: list[tuple[str, np.ndarray]] = field(default_factory=list)


def _load_registered(u_id: str) -> list[tuple[str, np.ndarray]]:
    with engine.connect() as conn:
        rows = face_repo.select_ready_faces(conn, u_id)
    entries: list[tuple[str, np.ndarray]] = []
    for r in rows:
        try:
            entries.append((r.crf_person_name, np.array(json.loads(r.crf_embedding), dtype=np.float32)))
        except (ValueError, TypeError):
            log.warning("[Face] crf_id=%s 임베딩 파싱 실패 - 건너뜀", r.crf_id)
    return entries


def _track_label(state: FaceState, face_active: bool, mask_active: bool) -> tuple[str, bool]:
    """오버레이/스냅샷용 (라벨, 경고여부)."""
    parts: list[str] = []
    alert = False
    if face_active:
        if not state.face_checked:
            parts.append("확인중")
        elif state.name:
            parts.append(state.name)
        else:
            parts.append("미등록")
            alert = True
    if mask_active and state.masked is not None:
        if state.masked:
            parts.append("마스크")
        else:
            parts.append("마스크 미착용")
            alert = True
    return " · ".join(parts) if parts else "얼굴", alert


def _draw_boxes(tracks: list[Track], states: dict[int, FaceState], face_active: bool,
                mask_active: bool, highlight_id: int | None) -> list[DrawBox]:
    boxes = []
    for t in tracks:
        label, alert = _track_label(states.setdefault(t.id, FaceState()), face_active, mask_active)
        boxes.append(DrawBox(t.box.x1, t.box.y1, t.box.x2, t.box.y2, label,
                             highlight=alert or t.id == highlight_id))
    return boxes


async def run_face(
    camera_id: int, rtsp: str, ai_settings: list[CameraAiRow], stop_event: asyncio.Event
) -> None:
    face_opt = find_option(ai_settings, ca_type=1, ca_number=1)
    mask_opt = find_option(ai_settings, ca_type=1, ca_number=2)
    face_active = bool(face_opt and face_opt.is_active)
    mask_active = bool(mask_opt and mask_opt.is_active)
    if not face_active and not mask_active:
        return

    def _camera_uid() -> str | None:
        with engine.connect() as conn:
            cam = camera_repo.select_camera_by_id(conn, camera_id)
        return cam.u_id if cam else None

    u_id = await asyncio.to_thread(_camera_uid)
    if u_id is None:
        log.warning("[Face] 카메라 %s 조회 실패로 러너 종료", camera_id)
        return

    tracker = IouTracker()
    states: dict[int, FaceState] = {}
    registered = RegisteredFaces()
    consecutive_failures = 0

    while not stop_event.is_set():
        frame = await extract_frame(rtsp)
        if not frame:
            consecutive_failures += 1
            if consecutive_failures >= ERROR_THRESHOLD:
                await mark_camera_error(camera_id, "Face")
                consecutive_failures = 0  # ERROR 강제 종료 대신 계속 재시도(자가복구)
            await asyncio.sleep(POLL_INTERVAL_SEC)
            continue

        consecutive_failures = 0
        if face_active and time.monotonic() - registered.loaded_at >= REGISTERED_RELOAD_SEC:
            registered.entries = await asyncio.to_thread(_load_registered, u_id)
            registered.loaded_at = time.monotonic()

        boxes, img = await asyncio.to_thread(detect_faces, frame)
        tracks = tracker.update(boxes)
        live_ids = {t.id for t in tracks}
        for dead in [tid for tid in states if tid not in live_ids]:
            del states[dead]

        for track in tracks:
            state = states.setdefault(track.id, FaceState())

            if face_active and not state.face_checked:
                emb = await asyncio.to_thread(embed_face, img, track.box)
                match = best_match(emb, registered.entries)
                state.face_checked = True
                state.name = match[0] if match else None
                if state.name is None and not state.face_notified:
                    state.face_notified = True
                    snapshot = annotate_to_data_url(
                        img, _draw_boxes(tracks, states, face_active, mask_active, track.id))
                    await publish_event(camera_id, "UNREGISTERED_FACE_DETECTED",
                                        confidence=track.box.confidence, image_url=snapshot)

            if mask_active and state.masked is None:
                masked, prob = await asyncio.to_thread(classify_mask, img, track.box)
                state.masked, state.mask_prob = masked, prob
                if not masked and not state.mask_notified:
                    state.mask_notified = True
                    snapshot = annotate_to_data_url(
                        img, _draw_boxes(tracks, states, face_active, mask_active, track.id))
                    await publish_event(camera_id, "NO_MASK_DETECTED",
                                        confidence=prob, image_url=snapshot)

        overlay = []
        for t in tracks:
            if t.missed_frames > 0:
                continue  # 이번 프레임에 매칭되지 않은 트랙은 오버레이에서 제외 (오래된 박스 잔류 방지)
            label, alert = _track_label(states[t.id], face_active, mask_active)
            overlay.append(detection_cache.make_box(t.box, img.width, img.height, label, "face", alert))
        detection_cache.merge_latest(camera_id, overlay, kinds={"face"})

        await asyncio.sleep(POLL_INTERVAL_SEC)
