"""로컬 Qwen2.5-0.5B-Instruct GGUF 모델 — llama-cpp-python으로 FastAPI 프로세스 안에서 직접 로드.

작은 모델이라 컨텍스트를 짧게 유지하고, RAG로 찾은 참고 자료 범위 밖은 추측하지 말라고 명시해야
환각 없이 안정적인 답변 초안이 나온다.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from app.qna_assist.retriever import KnowledgeChunk

logger = logging.getLogger(__name__)

MODEL_FILENAME = "Qwen2.5-0.5B-Instruct-Q4_K_M.gguf"
N_CTX = 4096
MAX_NEW_TOKENS = 400

_llm: Any | None = None


def load_model(models_dir: Path) -> None:
    global _llm
    try:
        from llama_cpp import Llama
    except ImportError:
        logger.warning(
            "llama-cpp-python 미설치 — /qna/suggest-answer(Qwen)는 503을 반환합니다"
        )
        return
    model_path = models_dir / MODEL_FILENAME
    if not model_path.exists():
        logger.warning(
            "Q&A 답변 보조 모델 파일이 없습니다: %s — /qna/suggest-answer는 503을 반환합니다", model_path
        )
        return
    _llm = Llama(model_path=str(model_path), n_ctx=N_CTX, n_threads=4, verbose=False)
    logger.info("Q&A 답변 보조 모델 로드 완료: %s", model_path)


def is_ready() -> bool:
    return _llm is not None


def _build_messages(
    qa_title: str, qa_category: str | None, qa_inquiry: str, sources: list[KnowledgeChunk]
) -> list[dict]:
    context = "\n\n".join(f"[{c.title}]\n{c.body}" for c in sources) if sources else "(참고할 자료를 찾지 못했습니다)"
    system = (
        "당신은 SmartEye CCTV 서비스의 고객 지원 담당자입니다. "
        "아래 참고 자료만 근거로 정중하고 간결한 한국어 답변 초안을 작성하세요. "
        "참고 자료에 없는 내용은 추측하지 말고, 확인이 필요하다고 안내하세요."
    )
    user = (
        f"[참고 자료]\n{context}\n\n"
        f"[문의 제목] {qa_title}\n"
        f"[카테고리] {qa_category or '-'}\n"
        f"[문의 내용]\n{qa_inquiry}\n\n"
        "위 문의에 대한 답변 초안을 작성해주세요."
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]


def generate_draft(
    qa_title: str, qa_category: str | None, qa_inquiry: str, sources: list[KnowledgeChunk]
) -> str:
    if _llm is None:
        raise RuntimeError("Q&A 답변 보조 모델이 로드되지 않았습니다")
    messages = _build_messages(qa_title, qa_category, qa_inquiry, sources)
    result = _llm.create_chat_completion(messages=messages, max_tokens=MAX_NEW_TOKENS, temperature=0.3)
    return result["choices"][0]["message"]["content"].strip()
