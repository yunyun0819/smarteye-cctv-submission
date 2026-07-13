"""러너 공통 헬퍼: 옵션 조회 + 연속 실패 카운트에 따른 카메라 ERROR 처리."""

from __future__ import annotations

import asyncio
import logging

from app.core.db import engine
from app.repositories import camera_repo
from app.schemas.camera import CameraAiRow

log = logging.getLogger(__name__)

ERROR_THRESHOLD = 3


def find_option(ai_settings: list[CameraAiRow], ca_type: int, ca_number: int) -> CameraAiRow | None:
    for ai in ai_settings:
        if ai.ca_type == ca_type and ai.ca_number == ca_number:
            return ai
    return None


async def mark_camera_error(camera_id: int, tag: str) -> None:
    log.error("[%s] 카메라 %s 연속 %d회 프레임 캡처 실패 (ERROR 처리 비활성화됨 - 원인 파악 전까지 임시 조치)", tag, camera_id, ERROR_THRESHOLD)

    # 원인 미상의 잦은 강제 ERROR 전환/ffmpeg 종료 문제로 임시 비활성화.
    # def _update() -> None:
    #     with engine.begin() as conn:
    #         camera_repo.update_camera_status(conn, camera_id, "ERROR")
    #
    # await asyncio.to_thread(_update)
