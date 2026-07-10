"""camera_vehicle_blacklist / camera_regular_vehicle / event_log(차량) 접근
(vehicleMapper.xml 1:1 대응).

camera_vehicle_entry_log 테이블은 삭제되었다(2026-07-07 마이그레이션으로 event_log에
일원화). 방향 확정 여부 판정도 event_log를 기준으로 한다."""

from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.engine import Connection


def select_blacklist(conn: Connection, u_id: str, plate: str):
    return conn.execute(
        text(
            "SELECT cvb_id, u_id, cvb_plate_text, cvb_hit_count FROM camera_vehicle_blacklist "
            "WHERE u_id = :uid AND cvb_plate_text = :plate"
        ),
        {"uid": u_id, "plate": plate},
    ).mappings().first()


def select_regular(conn: Connection, u_id: str, plate: str):
    return conn.execute(
        text(
            "SELECT crv_id, u_id, crv_plate_text FROM camera_regular_vehicle "
            "WHERE u_id = :uid AND crv_plate_text = :plate"
        ),
        {"uid": u_id, "plate": plate},
    ).mappings().first()


def has_open_entrance(conn: Connection, u_id: str, plate: str) -> bool:
    """이 번호판의 가장 최근 확정 입/출차 이벤트가 '입차'인지 확인 (출차 처리 전 짝 카메라
    검증용). vehicleMapper.xml의 selectEntryLogsByUserId와 동일하게 event_log의
    el_event_title(입차%/출차%)로 방향을 역산한다 — camera_vehicle_entry_log는 더 이상
    존재하지 않으므로 event_log를 유일한 출처로 삼는다."""
    row = conn.execute(
        text(
            "SELECT CASE WHEN el.el_event_title LIKE '입차%' THEN 'entrance' "
            "            WHEN el.el_event_title LIKE '출차%' THEN 'exit' END AS status "
            "FROM event_log el "
            "JOIN camera c ON el.el_camera_id = c.c_id "
            "JOIN event_type_code etc ON el.etc_event_type_id = etc.etc_event_type_id "
            "WHERE c.u_id = :uid AND el.el_plate_number = :plate "
            "AND etc.etc_event_type_code = 'vehicle' "
            "AND (el.el_event_title LIKE '입차%' OR el.el_event_title LIKE '출차%') "
            "AND (el.el_is_duplicate IS NULL OR el.el_is_duplicate = 'N') "
            "ORDER BY el.el_detected_at DESC LIMIT 1"
        ),
        {"uid": u_id, "plate": plate},
    ).mappings().first()
    return row is not None and row["status"] == "entrance"


def increment_blacklist_hit_count(conn: Connection, u_id: str, plate: str) -> None:
    conn.execute(
        text(
            "UPDATE camera_vehicle_blacklist SET cvb_hit_count = cvb_hit_count + 1 "
            "WHERE u_id = :uid AND cvb_plate_text = :plate"
        ),
        {"uid": u_id, "plate": plate},
    )
