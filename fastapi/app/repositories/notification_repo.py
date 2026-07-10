"""notification_settings 조회 (Spring notificationSettingMapper.xml과 1:1 대응).

FastAPI는 이 테이블에 쓰지 않고, perimeter_runner의 야간강화모드(night)가 사용자의
NIGHT_MODE 알림 설정값만 읽어간다. 설정 행 자체가 없으면(사용자가 한 번도 안 건드림)
Settings.jsx의 기본값(false)과 동일하게 비활성으로 취급한다.
"""

from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.engine import Connection


def select_night_mode_enabled(conn: Connection, u_id: str) -> bool:
    row = conn.execute(
        text(
            "SELECT ns_is_enabled FROM notification_settings "
            "WHERE u_id = :uid AND ns_notification_type = 'NIGHT_MODE'"
        ),
        {"uid": u_id},
    ).first()
    return bool(row[0]) if row else False
