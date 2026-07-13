"""camera / camera_ai 접근 (cameraMapper.xml 1:1 대응). 모든 함수는 동기이며
호출자가 asyncio.to_thread로 오프로드한다."""

from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.engine import Connection

from app.schemas.camera import CameraAiRow, CameraRow


def select_all_online_cameras(conn: Connection, user_id: str | None = None) -> list[CameraRow]:
    # ERROR도 후보에 포함: 패치 전 다른 인스턴스가 아직도 실패 시 ERROR를 쓸 수 있어
    # ONLINE만 보면 그 인스턴스의 오작동에 이 인스턴스까지 끌려간다. 도달 가능성
    # 체크(reconciler._rtsp_reachable)가 실질적인 게이트 역할을 하므로 안전하다.
    # 사용자가 명시적으로 끈 OFFLINE만 제외한다.
    query = (
        "SELECT c_id, u_id, rtsp, c_status FROM camera "
        "WHERE c_status IN ('ONLINE', 'ERROR') AND c_deleted_at IS NULL"
    )
    params: dict = {}
    if user_id:
        query += " AND u_id = :uid"
        params["uid"] = user_id
    rows = conn.execute(text(query), params).mappings()
    return [CameraRow(c_id=r.c_id, u_id=r.u_id, rtsp=r.rtsp, c_status=r.c_status) for r in rows]


def select_camera_by_id(conn: Connection, camera_id: int) -> CameraRow | None:
    row = conn.execute(
        text("SELECT c_id, u_id, rtsp, c_status FROM camera WHERE c_id = :cid"),
        {"cid": camera_id},
    ).mappings().first()
    if row is None:
        return None
    return CameraRow(c_id=row.c_id, u_id=row.u_id, rtsp=row.rtsp, c_status=row.c_status)


def select_camera_ai_by_camera_id(conn: Connection, camera_id: int) -> list[CameraAiRow]:
    rows = conn.execute(
        text(
            "SELECT ca_id, c_id, ca_type, ca_number, is_active, ca_sensitivity, ca_config "
            "FROM camera_ai WHERE c_id = :cid ORDER BY ca_type, ca_number"
        ),
        {"cid": camera_id},
    ).mappings()
    return [
        CameraAiRow(
            ca_id=r.ca_id,
            c_id=r.c_id,
            ca_type=r.ca_type,
            ca_number=r.ca_number,
            is_active=bool(r.is_active),
            ca_sensitivity=r.ca_sensitivity,
            ca_config=r.ca_config,
        )
        for r in rows
    ]


def update_camera_status(conn: Connection, camera_id: int, status: str) -> None:
    # c_status != :status 가드: 매 reconcile 주기(수 초)마다 불필요한 쓰기를 피한다.
    conn.execute(
        text("UPDATE camera SET c_status = :status WHERE c_id = :cid AND c_status != :status"),
        {"status": status, "cid": camera_id},
    )
