from fastapi import APIRouter

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/ping")
def ping() -> dict:
    """AI 라우터 연결 확인용 placeholder. 실제 모델 추론 엔드포인트는 여기에 추가."""
    return {"message": "ai router ready"}
