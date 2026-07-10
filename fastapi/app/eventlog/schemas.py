"""[김도희] /event/classify API 요청·응답 (Spring EventClassificationRequestVO/ResultVO 와 동일 필드)"""
from pydantic import BaseModel


class EventClassifyRequest(BaseModel):
    eventType: str = "alert"
    hour: int = 12
    frequency1h: int = 0
    location: str | None = None
    model: str = "SGDRegressor"
    isBlacklist: str = "N"
    labelRiskScore: int | None = None


class EventClassifyResponse(BaseModel):
    modelName: str
    predictedType: str
    predictedSeverity: str
    confidenceScore: float
    riskScore: int
    aiReason: str
