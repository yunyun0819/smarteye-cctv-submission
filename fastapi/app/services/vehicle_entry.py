"""입출차 확정/기록 (VehicleEntryProcessor + VehicleService.recordEntry 병합 포팅)."""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass

from app.core.db import engine
from app.repositories import camera_repo, vehicle_repo
from app.services.event_client import publish_event

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class EntryResult:
    is_blacklist: bool
    is_regular: bool
    status: str  # 최종 확정된 상태(entrance/exit/detected) — 짝 카메라 검증으로 강등될 수 있음


def _process_vehicle_entry(
    camera_id: int, plate_text: str, status: str,
    check_blacklist: bool, check_regular: bool, verify_pairing: bool,
) -> EntryResult | None:
    with engine.begin() as conn:
        camera = camera_repo.select_camera_by_id(conn, camera_id)
        if camera is None:
            log.warning("카메라 %s를 찾을 수 없어 입출차 기록을 생략함", camera_id)
            return None
        u_id = camera.u_id

        # 짝 카메라(입차 전용/출차 전용) 검증: 출차 카메라에 찍혀도 매칭되는 입차 기록이
        # 없으면 방향 미확정(detected)으로 강등한다 (단순 오탐/이미 주차돼 있던 차량 등).
        effective_status = status
        if verify_pairing and status == "exit" and not vehicle_repo.has_open_entrance(conn, u_id, plate_text):
            log.info("[VehicleEntry] %s: 매칭되는 입차 기록이 없어 출차를 미확정 감지로 처리", plate_text)
            effective_status = "detected"

        is_blacklist = check_blacklist and vehicle_repo.select_blacklist(conn, u_id, plate_text) is not None
        is_regular = check_regular and vehicle_repo.select_regular(conn, u_id, plate_text) is not None
        if is_blacklist:
            vehicle_repo.increment_blacklist_hit_count(conn, u_id, plate_text)
    return EntryResult(is_blacklist, is_regular, effective_status)


async def record_and_notify(
    camera_id: int, plate_text: str, confidence: float, status: str,
    check_blacklist: bool, check_regular: bool, image_url: str | None = None,
    verify_pairing: bool = False,
) -> None:
    entry = await asyncio.to_thread(
        _process_vehicle_entry, camera_id, plate_text, status,
        check_blacklist, check_regular, verify_pairing,
    )
    effective_status = entry.status if entry else status
    if effective_status not in ("entrance", "exit"):
        return  # status="detected"(방향 미확정)는 event_log에 남기지 않음
    event_type = "VEHICLE_ENTRY_DETECTED" if effective_status == "entrance" else "VEHICLE_EXIT_DETECTED"
    await publish_event(
        camera_id,
        event_type,
        confidence,
        plate_number=plate_text,
        is_blacklist="Y" if entry and entry.is_blacklist else "N",
        image_url=image_url,
    )
