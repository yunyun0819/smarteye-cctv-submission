"""Gemini API 기반 Q&A 답변 초안 생성 — 로컬 Qwen 모델(llm.py)의 대안 옵션.

답변 화면에서 관리자가 'Gemini' 소스를 선택했을 때만 호출된다. GOOGLE_API_KEY가
설정되지 않은 환경(로컬 개발 등)에서는 is_ready()가 False를 반환해 라우터가 503을 준다.
llm.py와 동일하게 retriever.search()가 찾은 참고자료(sources)를 라우터로부터 받아
프롬프트에 그대로 삽입한다 — RAG 검색 로직 자체는 이 모듈에 두지 않는다.
"""

from __future__ import annotations

import logging

from google import genai

from app.core.config import settings
from app.qna_assist.retriever import KnowledgeChunk

logger = logging.getLogger(__name__)

MODEL_NAME = "gemini-2.5-flash"

_client: genai.Client | None = None


def _get_client() -> genai.Client:
    global _client
    if _client is None:
        _client = genai.Client(api_key=settings.GOOGLE_API_KEY)
    return _client


def is_ready() -> bool:
    return bool(settings.GOOGLE_API_KEY)


def _build_prompt(
    qa_title: str, qa_category: str | None, qa_inquiry: str, sources: list[KnowledgeChunk]
) -> str:
    context = "\n\n".join(f"[{c.title}]\n{c.body}" for c in sources) if sources else "(참고할 자료를 찾지 못했습니다)"
    return (
        "당신은 SmartEye CCTV 서비스의 고객 지원 담당자입니다. "
        "아래 참고 자료만 근거로 정중하고 간결한 한국어 답변 초안을 작성하세요. "
        "참고 자료에 없는 내용은 추측하지 말고, 확인이 필요하다고 안내하세요.\n\n"
        f"[참고 자료]\n{context}\n\n"
        f"[문의 제목] {qa_title}\n"
        f"[카테고리] {qa_category or '-'}\n"
        f"[문의 내용]\n{qa_inquiry}\n\n"
        "위 문의에 대한 답변 초안을 작성해주세요."
    )


def generate_draft(
    qa_title: str, qa_category: str | None, qa_inquiry: str, sources: list[KnowledgeChunk]
) -> str:
    if not is_ready():
        raise RuntimeError("GOOGLE_API_KEY가 설정되지 않았습니다")
    prompt = _build_prompt(qa_title, qa_category, qa_inquiry, sources)
    response = _get_client().models.generate_content(model=MODEL_NAME, contents=prompt)
    return (response.text or "").strip()
