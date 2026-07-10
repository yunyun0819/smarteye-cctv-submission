"""RAG 지식베이스 검색 — knowledge/*.md(웹 사용 설명서) + DB(authority/qna/security_setting/terms/notice)를
절/행 단위 청크로 만들어 단순 키워드 매칭으로 상위 문단을 찾는다.

임베딩 없이 문의 텍스트의 토큰(2글자 이상)이 각 청크에 몇 개 포함되는지로 점수를 매긴다.
0.5B 소형 모델 특성상 컨텍스트를 짧게 유지해야 하므로 상위 소수 청크만 넘긴다.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import text

from app.core.db import engine

logger = logging.getLogger(__name__)

TOP_K = 4
CHUNK_MAX_CHARS = 700  # 청크 하나당 프롬프트에 넣을 최대 길이

# authority.au_role은 영어로 저장 — CLAUDE.md 규약과 동일하게 한국어로 표기
AU_ROLE_LABEL = {"manager": "관리자", "operator": "운영자", "viewer": "뷰어"}
PERM_LABELS = [
    ("au_camera_sel", "카메라 영상 조회"),
    ("au_event_sel", "이벤트 로그 조회"),
    ("au_camera_setting", "카메라 설정 변경"),
    ("au_ai_analyze_setting", "AI 분석 설정"),
    ("au_user_management", "사용자 관리"),
    ("au_system_setting", "시스템 설정"),
    ("au_ai_video_analysis", "AI 영상 분석"),
]

SS_NAME_LABEL = {
    "MIN_PASSWORD_LENGTH": "최소 비밀번호 길이",
    "REQUIRE_UPPERCASE": "비밀번호 대문자 포함 필수",
    "REQUIRE_NUMBER": "비밀번호 숫자 포함 필수",
    "REQUIRE_SPECIAL": "비밀번호 특수문자 포함 필수",
    "PASSWORD_EXPIRE_DAYS": "비밀번호 만료 기간(일)",
    "SESSION_TIMEOUT_MINUTES": "세션 자동 로그아웃(분)",
    "MAX_FAILED_LOGINS": "로그인 실패 허용 횟수",
}


@dataclass
class KnowledgeChunk:
    kind: str   # "manual" | "authority" | "security" | "terms" | "notice" | "qna"
    title: str
    body: str


_manual_chunks: list[KnowledgeChunk] = []


def load_knowledge(knowledge_dir: Path) -> int:
    """앱 기동 시 1회 호출. knowledge/*.md를 ###(없으면 ##) 제목 단위로 분할해 메모리에 올린다."""
    global _manual_chunks
    chunks: list[KnowledgeChunk] = []
    if knowledge_dir.exists():
        for md in sorted(knowledge_dir.glob("*.md")):
            content = md.read_text(encoding="utf-8")
            section = ""  # 현재 ## 대분류 제목 (절 제목 접두어로 사용)
            title, body_lines = None, []

            def flush():
                if title and body_lines:
                    body = "\n".join(body_lines).strip()
                    if body:
                        chunks.append(KnowledgeChunk(kind="manual", title=title, body=body))

            for line in content.splitlines():
                if line.startswith("### "):
                    flush()
                    title = (f"{section} — " if section else "") + line[4:].strip()
                    body_lines = []
                elif line.startswith("## "):
                    flush()
                    section = line[3:].strip()
                    title, body_lines = None, []
                elif title is not None:
                    body_lines.append(line)
            flush()
    _manual_chunks = chunks
    logger.info("Q&A 지식베이스(설명서) 로드: %d개 절 (%s)", len(chunks), knowledge_dir)
    return len(chunks)


def _tokenize(query: str) -> list[str]:
    tokens = re.split(r"[\s\W]+", query)
    return list({t for t in tokens if len(t) >= 2})


def _authority_chunk(conn) -> KnowledgeChunk | None:
    rows = conn.execute(text("SELECT * FROM authority ORDER BY au_id")).mappings().all()
    if not rows:
        return None
    lines = []
    for row in rows:
        role = AU_ROLE_LABEL.get(row["au_role"], row["au_role"])
        allowed = [label for col, label in PERM_LABELS if row.get(col)]
        lines.append(f"- {role}: " + (", ".join(allowed) if allowed else "권한 없음"))
    body = "역할별 권한 (authority 테이블 기준):\n" + "\n".join(lines)
    return KnowledgeChunk(kind="authority", title="사용자 역할별 권한 정책", body=body)


def _security_chunk(conn) -> KnowledgeChunk | None:
    rows = conn.execute(
        text("SELECT ss_name, ss_val FROM security_setting ORDER BY ss_id")
    ).mappings().all()
    if not rows:
        return None
    lines, whitelist_ips = [], []
    for row in rows:
        name, val = row["ss_name"], row["ss_val"]
        if name == "IP_WHITELIST":
            whitelist_ips.append(val)
            continue
        lines.append(f"- {SS_NAME_LABEL.get(name, name)}: {val}")
    if whitelist_ips:
        lines.append(f"- 허용된 IP 화이트리스트: {', '.join(whitelist_ips)}")
    body = "현재 적용 중인 보안 설정 (security_setting 테이블 기준):\n" + "\n".join(lines)
    return KnowledgeChunk(kind="security", title="현재 보안 설정 값", body=body)


def _terms_chunks(conn) -> list[KnowledgeChunk]:
    rows = conn.execute(
        text("SELECT t_title, t_context, t_req FROM terms WHERE t_upload = 1")
    ).mappings().all()
    chunks = []
    for row in rows:
        req = "필수 동의" if row["t_req"] else "선택 동의"
        body = f"({req} 약관)\n{row['t_context']}"
        chunks.append(KnowledgeChunk(kind="terms", title=f"약관 — {row['t_title']}", body=body[:CHUNK_MAX_CHARS]))
    return chunks


def _notice_chunks(conn) -> list[KnowledgeChunk]:
    # 대상별로 행이 복제되는 공지/메세지 중, 전체 공개 공지(no_type='공지', no_target='전체')만 RAG 대상으로 삼는다.
    # 특정 회사/사용자에게만 보낸 메세지는 다른 문의자에게 노출되면 안 되므로 제외.
    rows = conn.execute(text(
        "SELECT DISTINCT no_title, no_context FROM notice "
        "WHERE no_upload = 1 AND no_type = '공지' AND no_target = '전체'"
    )).mappings().all()
    chunks = []
    for row in rows:
        chunks.append(KnowledgeChunk(
            kind="notice", title=f"공지 — {row['no_title']}", body=(row["no_context"] or "")[:CHUNK_MAX_CHARS]
        ))
    return chunks


def _qna_chunks(conn) -> list[KnowledgeChunk]:
    rows = conn.execute(text(
        "SELECT qa_title, qa_category, qa_inquiry, qa_answer FROM qna "
        "WHERE qa_result = 'answered' AND qa_answer IS NOT NULL AND qa_answer != '' "
        "ORDER BY qa_areg DESC LIMIT 200"
    )).mappings().all()
    chunks = []
    for row in rows:
        body = f"문의: {row['qa_inquiry']}\n답변: {row['qa_answer']}"
        title = f"과거 문의 — {row['qa_title']}"
        if row["qa_category"]:
            title += f" ({row['qa_category']})"
        chunks.append(KnowledgeChunk(kind="qna", title=title, body=body[:CHUNK_MAX_CHARS]))
    return chunks


def _db_chunks() -> list[KnowledgeChunk]:
    chunks: list[KnowledgeChunk] = []
    try:
        with engine.connect() as conn:
            for chunk in (_authority_chunk(conn), _security_chunk(conn)):
                if chunk:
                    chunks.append(chunk)
            chunks.extend(_terms_chunks(conn))
            chunks.extend(_notice_chunks(conn))
            chunks.extend(_qna_chunks(conn))
    except Exception:
        logger.exception("Q&A RAG용 DB 조회 실패 — 설명서만으로 검색을 계속합니다")
    return chunks


def search(query: str, top_k: int = TOP_K) -> list[KnowledgeChunk]:
    tokens = _tokenize(query)
    if not tokens:
        return []

    candidates = list(_manual_chunks) + _db_chunks()
    if not candidates:
        return []

    scored: list[tuple[float, KnowledgeChunk]] = []
    for chunk in candidates:
        score = sum(
            2.0 if t in chunk.title else 1.0
            for t in tokens if t in chunk.title or t in chunk.body
        )
        if score > 0:
            scored.append((score, chunk))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [
        KnowledgeChunk(kind=c.kind, title=c.title, body=c.body[:CHUNK_MAX_CHARS])
        for _, c in scored[:top_k]
    ]
