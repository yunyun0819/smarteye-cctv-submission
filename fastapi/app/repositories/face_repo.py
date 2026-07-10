"""camera_registered_face 접근 (Spring faceMapper.xml과 1:1 대응).

CRUD(등록/삭제/목록)는 Spring이 담당하고, FastAPI는
- PENDING 행 조회 → 임베딩 계산 결과 저장 (face_enrollment 워커)
- READY 행 조회 → 러너의 실시간 매칭
만 수행한다. 모든 함수는 동기이며 호출자가 asyncio.to_thread로 오프로드한다.
"""

from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.engine import Connection


def select_pending_faces(conn: Connection, limit: int = 10):
    return conn.execute(
        text(
            "SELECT crf_id, u_id, crf_person_name, crf_image FROM camera_registered_face "
            "WHERE crf_status = 'PENDING' ORDER BY crf_added_at LIMIT :limit"
        ),
        {"limit": limit},
    ).mappings().all()


def select_ready_faces(conn: Connection, u_id: str):
    return conn.execute(
        text(
            "SELECT crf_id, crf_person_name, crf_embedding FROM camera_registered_face "
            "WHERE u_id = :uid AND crf_status = 'READY' AND crf_embedding IS NOT NULL"
        ),
        {"uid": u_id},
    ).mappings().all()


def update_embedding(conn: Connection, crf_id: int, embedding_json: str) -> None:
    conn.execute(
        text(
            "UPDATE camera_registered_face "
            "SET crf_embedding = :emb, crf_status = 'READY', crf_error = NULL "
            "WHERE crf_id = :id"
        ),
        {"emb": embedding_json, "id": crf_id},
    )


def mark_failed(conn: Connection, crf_id: int, error: str) -> None:
    conn.execute(
        text(
            "UPDATE camera_registered_face SET crf_status = 'FAILED', crf_error = :err "
            "WHERE crf_id = :id"
        ),
        {"err": error[:255], "id": crf_id},
    )
