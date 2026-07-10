"""기동 시 1회 실행하는 멱등 스키마 보정.

이 프로젝트는 별도 마이그레이션 도구 없이 DB를 수동 관리하므로, FastAPI가 필요로
하는 신규 테이블/컬럼 변경만 여기서 idempotent하게 보장한다 (main.py lifespan에서 호출).

- camera_registered_face: 안면 인식 등록 인물. CRUD는 Spring(/api/faces)이 담당하고,
  FastAPI는 crf_status='PENDING' 행의 임베딩을 계산해 채운다(services/face_enrollment.py).
- event_log.el_image_url: 검출 스냅샷을 base64 data URL로 통째로 저장하므로
  VARCHAR로는 부족 → MEDIUMTEXT로 확장.
- event_log.el_confidence: 감지 콜백(EventDetectionCallbackVO.confidence, 0~1)이
  기존엔 Spring에서 필터링에만 쓰이고 저장되지 않았음 → 통계(/api/analysis/*)의
  평균 인식 정확도 계산을 위해 컬럼 추가.
"""

from __future__ import annotations

import logging

from sqlalchemy import text

from app.core.db import engine

log = logging.getLogger(__name__)

_CREATE_REGISTERED_FACE = """
CREATE TABLE IF NOT EXISTS camera_registered_face (
    crf_id          BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '등록 인물 PK',
    u_id            VARCHAR(100) NOT NULL COMMENT '등록한 사용자 ID',
    crf_person_name VARCHAR(100) NOT NULL COMMENT '등록 인물 이름',
    crf_image       MEDIUMTEXT   NOT NULL COMMENT '원본 얼굴 사진 (base64)',
    crf_embedding   MEDIUMTEXT   NULL     COMMENT '계산된 얼굴 임베딩 (JSON 배열)',
    crf_status      VARCHAR(20)  NOT NULL DEFAULT 'PENDING' COMMENT '처리 상태: PENDING/READY/FAILED',
    crf_error       VARCHAR(255) NULL     COMMENT '임베딩 계산 실패 사유',
    crf_added_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '등록 일시',
    KEY idx_crf_user (u_id)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT '안면 인식 등록 인물 (얼굴 임베딩은 FastAPI가 비동기로 계산)'
"""


def ensure_schema() -> None:
    with engine.begin() as conn:
        conn.execute(text(_CREATE_REGISTERED_FACE))

        row = conn.execute(
            text(
                "SELECT DATA_TYPE FROM information_schema.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'event_log' "
                "AND COLUMN_NAME = 'el_image_url'"
            )
        ).first()
        if row and row[0].lower() not in ("mediumtext", "longtext"):
            log.info("event_log.el_image_url %s -> MEDIUMTEXT 확장", row[0])
            conn.execute(
                text(
                    "ALTER TABLE event_log MODIFY el_image_url MEDIUMTEXT NULL "
                    "COMMENT '검출 스냅샷 이미지 (base64 data URL)'"
                )
            )

        confidence_row = conn.execute(
            text(
                "SELECT 1 FROM information_schema.COLUMNS "
                "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'event_log' "
                "AND COLUMN_NAME = 'el_confidence'"
            )
        ).first()
        if not confidence_row:
            log.info("event_log.el_confidence 컬럼 추가")
            conn.execute(
                text(
                    "ALTER TABLE event_log ADD COLUMN el_confidence DECIMAL(5,4) NULL "
                    "COMMENT 'AI 감지 신뢰도 (0~1)'"
                )
            )
