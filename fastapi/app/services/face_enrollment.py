"""등록 인물 임베딩 계산 워커.

Spring이 INSERT한 camera_registered_face의 PENDING 행(base64 얼굴 사진)을 주기적으로
가져와 얼굴 검출 → SFace 임베딩을 계산해 READY로 전환한다. 얼굴이 안 잡히면 FAILED +
사유 저장(프론트에서 상태 표시). reconciler처럼 lifespan에서 asyncio.Task로 기동한다.
"""

from __future__ import annotations

import asyncio
import base64
import json
import logging

from app.core.db import engine
from app.repositories import face_repo

log = logging.getLogger(__name__)

POLL_INTERVAL_SEC = 5.0


def _decode_image(raw: str) -> bytes:
    """data:image/...;base64,XXXX 또는 순수 base64 문자열 모두 허용."""
    if "," in raw and raw.strip().startswith("data:"):
        raw = raw.split(",", 1)[1]
    return base64.b64decode(raw)


def _process_one(row) -> None:
    """PENDING 1건 처리 (동기, to_thread에서 실행)."""
    from app.vision.face.detector import detect_faces
    from app.vision.face.embedding import embed_face

    try:
        jpeg = _decode_image(row.crf_image)
        boxes, img = detect_faces(jpeg)
        if not boxes:
            with engine.begin() as conn:
                face_repo.mark_failed(conn, row.crf_id, "사진에서 얼굴을 찾지 못했습니다")
            return
        # 여러 명이 찍혔으면 가장 큰 얼굴을 대상자로 간주
        target = max(boxes, key=lambda b: b.area)
        emb = embed_face(img, target)
        with engine.begin() as conn:
            face_repo.update_embedding(conn, row.crf_id, json.dumps(emb.tolist()))
        log.info("[FaceEnrollment] '%s'(crf_id=%s) 임베딩 등록 완료", row.crf_person_name, row.crf_id)
    except Exception as e:
        log.exception("[FaceEnrollment] crf_id=%s 처리 실패", row.crf_id)
        with engine.begin() as conn:
            face_repo.mark_failed(conn, row.crf_id, str(e))


async def run_forever(stop_event: asyncio.Event) -> None:
    while not stop_event.is_set():
        try:
            def _load():
                with engine.connect() as conn:
                    return face_repo.select_pending_faces(conn)

            pending = await asyncio.to_thread(_load)
            for row in pending:
                await asyncio.to_thread(_process_one, row)
        except Exception:
            log.exception("[FaceEnrollment] 사이클 실패")
        await asyncio.sleep(POLL_INTERVAL_SEC)
