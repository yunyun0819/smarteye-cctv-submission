"""POST /qna/suggest-answer 요청·응답 (Spring AdminServiceImpl.getQnAAiDraft 연동)"""
from pydantic import BaseModel


class QnaSuggestRequest(BaseModel):
    qa_title: str = ""
    qa_category: str | None = None
    qa_inquiry: str
    model_source: str = "local"  # "local"(Qwen2.5-0.5B) | "gemini"(Gemini API)


class QnaSuggestSource(BaseModel):
    kind: str  # "manual" | "authority" | "security" | "terms" | "notice" | "qna"
    title: str


class QnaSuggestResponse(BaseModel):
    draft: str
    sources: list[QnaSuggestSource]
    modelName: str
