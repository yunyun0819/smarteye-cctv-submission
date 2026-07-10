"""camera_ai(ca_type=3/outdoor, ca_number=3/fall)의 is_active 값에 맞춰
reconciler가 FallDetector 스레드를 자동 기동/중지하도록 잇는 어댑터.

FallDetector 자체는 스레드 기반(threading.Event)으로 동작하므로, 다른 러너처럼
asyncio.Task 본체에서 직접 루프를 돌리지 않고 시작만 위임한 뒤 reconciler의
stop_event(asyncio.Event)가 set될 때까지 대기하다가 종료 시 스레드를 멈춘다.
"""

from __future__ import annotations

import asyncio

from app.core.config import settings
from app.fall_detection.detector import fall_detector
from app.schemas.camera import CameraAiRow


async def run_fall_detection(
    camera_id: int, rtsp: str, ai_settings: list[CameraAiRow], stop_event: asyncio.Event
) -> None:
    callback_url = f"{settings.SPRINGBOOT_BASE_URL}/api/notifications/fall-event"
    event_ingest_url = f"{settings.SPRINGBOOT_BASE_URL}/api/events/detection-callback"

    started = await asyncio.to_thread(
        fall_detector.start, camera_id, rtsp, callback_url, event_ingest_url
    )
    if not started:
        # 수동 시작(NotificationController) 등으로 이미 실행 중인 카메라 — reconciler가
        # 별도로 중지시키지 않도록 여기서 바로 반환한다.
        return

    try:
        await stop_event.wait()
    finally:
        await asyncio.to_thread(fall_detector.stop, camera_id)
