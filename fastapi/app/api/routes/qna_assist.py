"""Q&A AI 답변 보조 API — POST /qna/suggest-answer (Spring AdminServiceImpl Q&A 답변 화면 연동)"""
from fastapi import APIRouter, HTTPException

from app.qna_assist import gemini, llm, retriever
from app.qna_assist.schemas import QnaSuggestRequest, QnaSuggestResponse, QnaSuggestSource

router = APIRouter(tags=["qna_assist"])


@router.post("/qna/suggest-answer", response_model=QnaSuggestResponse)
def suggest_answer(req: QnaSuggestRequest) -> QnaSuggestResponse:
    query = f"{req.qa_title} {req.qa_inquiry}"
    sources = retriever.search(query)

    if req.model_source == "gemini":
        if not gemini.is_ready():
            raise HTTPException(status_code=503, detail="Gemini API 키(GOOGLE_API_KEY)가 설정되지 않았습니다")
        draft = gemini.generate_draft(req.qa_title, req.qa_category, req.qa_inquiry, sources)
        model_name = gemini.MODEL_NAME
    else:
        if not llm.is_ready():
            raise HTTPException(status_code=503, detail="Q&A 답변 보조 모델이 아직 준비되지 않았습니다")
        draft = llm.generate_draft(req.qa_title, req.qa_category, req.qa_inquiry, sources)
        model_name = llm.MODEL_FILENAME

    return QnaSuggestResponse(
        draft=draft,
        sources=[QnaSuggestSource(kind=s.kind, title=s.title) for s in sources],
        modelName=model_name,
    )
