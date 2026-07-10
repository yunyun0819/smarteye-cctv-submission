"""Spring의 기존 이벤트 콜백 엔드포인트 호출.

Java는 EventDetectionBridgeService.handleDetection()을 인프로세스로 호출했지만,
FastAPI는 별도 프로세스이므로 실제 HTTP POST가 필요하다. 실패해도 러너 루프는 계속
진행한다(fire-and-forget, 탐지 자체를 막지 않기 위함).
"""

from __future__ import annotations

import logging

import httpx

from app.core.config import settings

log = logging.getLogger(__name__)


async def publish_event(
    camera_id: int,
    event_type: str,
    confidence: float,
    *,
    plate_number: str | None = None,
    is_blacklist: str = "N",
    image_url: str | None = None,
) -> None:
    """image_url: 검출 박스를 그린 스냅샷의 data URL(vision/annotate.py) —
    event_log.el_image_url에 그대로 저장된다."""
    payload = {
        "cameraId": camera_id,
        "confidence": confidence,
        "eventType": event_type,
        "plateNumber": plate_number,
        "isBlacklist": is_blacklist,
        "imageUrl": image_url,
    }
    url = f"{settings.SPRINGBOOT_BASE_URL}/api/events/detection-callback"
    try:
        async with httpx.AsyncClient(timeout=settings.EVENT_CALLBACK_TIMEOUT_SEC) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
    except httpx.HTTPError as e:
        log.warning("이벤트 콜백 실패 (camera=%s, type=%s): %s", camera_id, event_type, e)
