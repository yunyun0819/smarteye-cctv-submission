"""카메라 러너 생명주기를 주기적 폴링으로 관리 (CameraService의 push 방식을 대체).

DB에서 desired runner 집합(카메라별 활성 러너 종류)을 계산해 현재 실행 중인
asyncio.Task와 diff한다. Spring이 CRUD/AI설정 변경 때마다 즉시 재시작을 트리거하던
방식 대신, 다음 폴링 주기(RECONCILE_INTERVAL_SEC)에 fingerprint가 달라지면
자동으로 취소+재시작한다.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
from contextlib import suppress
from dataclasses import dataclass
from enum import Enum
from typing import Callable
from urllib.parse import urlparse

from app.core.config import settings
from app.core.db import engine
from app.repositories import camera_repo
from app.runners.entrance_runner import run_entrance
from app.runners.fall_runner import run_fall_detection
from app.runners.face_runner import run_face
from app.runners.lpr_runner import run_lpr
from app.runners.perimeter_runner import run_perimeter
from app.runners.store_runner import run_store
from app.runners.vehicle_tracking_runner import run_vehicle_tracking
from app.schemas.ca_config import parse_ca_config
from app.schemas.camera import CameraAiRow

log = logging.getLogger(__name__)


class RunnerKind(str, Enum):
    LPR = "lpr"
    VEHICLE_TRACKING = "vehicle_tracking"
    ENTRANCE = "entrance"
    FALL_DETECTION = "fall_detection"
    FACE = "face"
    STORE = "store"
    PERIMETER = "perimeter"


RUNNER_ENTRYPOINT: dict[RunnerKind, Callable] = {
    RunnerKind.LPR: run_lpr,
    RunnerKind.VEHICLE_TRACKING: run_vehicle_tracking,
    RunnerKind.ENTRANCE: run_entrance,
    RunnerKind.FALL_DETECTION: run_fall_detection,
    RunnerKind.FACE: run_face,
    RunnerKind.STORE: run_store,
    RunnerKind.PERIMETER: run_perimeter,
}


@dataclass(frozen=True)
class DesiredRunner:
    camera_id: int
    kind: RunnerKind
    rtsp: str
    ai_settings: tuple[CameraAiRow, ...]
    fingerprint: str


def _fingerprint(rtsp: str, ai_list: list[CameraAiRow]) -> str:
    parts = [rtsp]
    for ai in sorted(ai_list, key=lambda a: (a.ca_type, a.ca_number)):
        parts.append(f"{ai.ca_type}:{ai.ca_number}:{ai.is_active}:{ai.ca_config}")
    return hashlib.sha1("|".join(parts).encode("utf-8")).hexdigest()


# CameraService.hasActiveLpr/hasActiveVehicleTracking/hasActiveEntrance 1:1 포팅
def has_active_lpr(ai_list: list[CameraAiRow]) -> bool:
    return any(ai.ca_type == 0 and ai.ca_number in (0, 1) and ai.is_active for ai in ai_list)


def has_active_vehicle_tracking(ai_list: list[CameraAiRow]) -> bool:
    for ai in ai_list:
        if ai.ca_type != 0 or not ai.is_active:
            continue
        if ai.ca_number == 4:
            return True
        if ai.ca_number == 1 and parse_ca_config(ai.ca_config).mode == "single":
            return True
    return False


def has_active_entrance(ai_list: list[CameraAiRow]) -> bool:
    return any(ai.ca_type == 1 and ai.ca_number in (0, 3) and ai.is_active for ai in ai_list)


# outdoor(ca_type=3, ca_number=3)의 "낙상 감지"와 indoor(ca_type=2, ca_number=2)의
# "응급상황"은 둘 다 동일한 FallDetector(낙상/발작/장시간낙상/의식불명)를 사용한다.
# (cameraTypes.js 옵션 순서 기준)
def has_active_fall(ai_list: list[CameraAiRow]) -> bool:
    return any(
        ((ai.ca_type == 3 and ai.ca_number == 3) or (ai.ca_type == 2 and ai.ca_number == 2))
        and ai.is_active
        for ai in ai_list
    )


def has_active_face(ai_list: list[CameraAiRow]) -> bool:
    return any(ai.ca_type == 1 and ai.ca_number in (1, 2) and ai.is_active for ai in ai_list)


# ca_number=2(이상행동)는 별도 담당자 구현 예정이라 제외
def has_active_store(ai_list: list[CameraAiRow]) -> bool:
    return any(ai.ca_type == 2 and ai.ca_number in (0, 1, 3) and ai.is_active for ai in ai_list)


# ca_number=3(낙상)는 app/fall_detection/에서 별도 담당자가 독립 구현 중이라 제외
def has_active_perimeter(ai_list: list[CameraAiRow]) -> bool:
    return any(ai.ca_type == 3 and ai.ca_number in (0, 1) and ai.is_active for ai in ai_list)


def compute_desired_runners(conn) -> list[DesiredRunner]:
    cameras = camera_repo.select_all_online_cameras(conn, user_id=settings.RECONCILE_USER_ID or None)
    desired: list[DesiredRunner] = []
    for cam in cameras:
        ai_list = camera_repo.select_camera_ai_by_camera_id(conn, cam.c_id)
        fp = _fingerprint(cam.rtsp, ai_list)
        if has_active_lpr(ai_list):
            desired.append(DesiredRunner(cam.c_id, RunnerKind.LPR, cam.rtsp, tuple(ai_list), fp))
        if has_active_vehicle_tracking(ai_list):
            desired.append(DesiredRunner(cam.c_id, RunnerKind.VEHICLE_TRACKING, cam.rtsp, tuple(ai_list), fp))
        if has_active_entrance(ai_list):
            desired.append(DesiredRunner(cam.c_id, RunnerKind.ENTRANCE, cam.rtsp, tuple(ai_list), fp))
        if has_active_fall(ai_list):
            desired.append(DesiredRunner(cam.c_id, RunnerKind.FALL_DETECTION, cam.rtsp, tuple(ai_list), fp))
        if has_active_face(ai_list):
            desired.append(DesiredRunner(cam.c_id, RunnerKind.FACE, cam.rtsp, tuple(ai_list), fp))
        if has_active_store(ai_list):
            desired.append(DesiredRunner(cam.c_id, RunnerKind.STORE, cam.rtsp, tuple(ai_list), fp))
        if has_active_perimeter(ai_list):
            desired.append(DesiredRunner(cam.c_id, RunnerKind.PERIMETER, cam.rtsp, tuple(ai_list), fp))
    return desired


async def _rtsp_reachable(rtsp: str, timeout: float) -> bool:
    """RTSP를 열어보지 않고 host:port TCP 연결만 짧게 시도해 이 인스턴스에서
    물리적으로 접근 가능한 카메라인지 저비용으로 판별한다 (계정 공유로 u_id 기반
    구분이 불가능한 상황의 대안)."""
    host = urlparse(rtsp).hostname
    port = urlparse(rtsp).port or 554
    if not host:
        return False
    try:
        _, writer = await asyncio.wait_for(asyncio.open_connection(host, port), timeout=timeout)
    except Exception:
        return False
    writer.close()
    with suppress(Exception):
        await writer.wait_closed()
    return True


class ReconciliationManager:
    def __init__(self, poll_interval: float = settings.RECONCILE_INTERVAL_SEC) -> None:
        self._poll_interval = poll_interval
        self._active: dict[tuple[int, RunnerKind], tuple[asyncio.Task, asyncio.Event, str]] = {}
        self._stopping = False

    async def run_forever(self) -> None:
        while not self._stopping:
            try:
                await self._reconcile_once()
            except Exception:
                log.exception("reconcile 사이클 실패")
            await asyncio.sleep(self._poll_interval)

    async def _reconcile_once(self) -> None:
        def _load() -> list[DesiredRunner]:
            with engine.connect() as conn:
                return compute_desired_runners(conn)

        desired = await asyncio.to_thread(_load)

        unique_cams = {d.camera_id: d.rtsp for d in desired}
        reachability = await asyncio.gather(
            *(_rtsp_reachable(rtsp, settings.RTSP_REACHABILITY_TIMEOUT_SEC) for rtsp in unique_cams.values())
        )
        reachable_ids = {cid for cid, ok in zip(unique_cams.keys(), reachability) if ok}
        unreachable_ids = set(unique_cams) - reachable_ids
        if unreachable_ids:
            log.warning("[Reconciler] 이 인스턴스에서 접근 불가한 카메라 제외 (ERROR 처리): %s", sorted(unreachable_ids))
        await asyncio.to_thread(self._sync_camera_status, reachable_ids, unreachable_ids)
        desired = [d for d in desired if d.camera_id in reachable_ids]

        desired_map = {(d.camera_id, d.kind): d for d in desired}

        for key, (task, stop_event, fp) in list(self._active.items()):
            d = desired_map.get(key)
            if d is None or d.fingerprint != fp:
                if key[0] in unreachable_ids:
                    reason = "카메라 접근 불가"
                elif d is None:
                    reason = "설정변경/비활성화"
                else:
                    reason = "설정변경"
                log.info("[Reconciler] 러너 중지: camera=%s kind=%s (%s)", key[0], key[1].value, reason)
                stop_event.set()
                task.cancel()
                with suppress(asyncio.CancelledError):
                    await task
                del self._active[key]

        for key, d in desired_map.items():
            if key not in self._active:
                log.info("[Reconciler] 러너 시작: camera=%s kind=%s", key[0], key[1].value)
                stop_event = asyncio.Event()
                entrypoint = RUNNER_ENTRYPOINT[d.kind]
                task = asyncio.create_task(entrypoint(d.camera_id, d.rtsp, list(d.ai_settings), stop_event))
                self._active[key] = (task, stop_event, d.fingerprint)

    @staticmethod
    def _sync_camera_status(reachable_ids: set[int], unreachable_ids: set[int]) -> None:
        """이 인스턴스가 실제로 확인한 도달 가능/불가 결과만 반영한다. 로컬 개발
        인스턴스 다수 + 배포 서버가 같은 DB를 같이 보고 있어, 매 사이클 도달 가능한
        카메라는 ONLINE으로 재확인(re-assert)해 다른 인스턴스가 남긴 ERROR를 자연
        복구시킨다. 모든 인스턴스가 도달 불가능할 때만 ERROR가 유지된다."""
        if not reachable_ids and not unreachable_ids:
            return
        with engine.begin() as conn:
            for cid in reachable_ids:
                camera_repo.update_camera_status(conn, cid, "ONLINE")
            for cid in unreachable_ids:
                camera_repo.update_camera_status(conn, cid, "ERROR")

    async def stop(self) -> None:
        self._stopping = True
        for task, stop_event, _ in self._active.values():
            stop_event.set()
            task.cancel()
        if self._active:
            await asyncio.gather(*(t for t, _, _ in self._active.values()), return_exceptions=True)
