"""[김도희] 이벤트 심각도 분류 API — POST /event/classify (Spring EventClassificationService 연동)"""
from fastapi import APIRouter

from app.eventlog.schemas import EventClassifyRequest, EventClassifyResponse
from app.eventlog.severity_classifier import classify_severity

router = APIRouter(tags=["eventlog"])


@router.post("/event/classify", response_model=EventClassifyResponse)
def event_classify(req: EventClassifyRequest) -> EventClassifyResponse:
    return classify_severity(req)
