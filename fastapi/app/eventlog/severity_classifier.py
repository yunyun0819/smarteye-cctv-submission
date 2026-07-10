"""이벤트 심각도 분류 — 온라인 ML 우선, 실패 시 규칙 기반 폴백"""

from app.eventlog.online_learner import predict_risk_score
from app.eventlog.schemas import EventClassifyRequest, EventClassifyResponse
from app.eventlog.severity_rules import rule_risk_score
from app.eventlog.severity_util import severity_from_risk_score


def _normalize_model_name(name: str | None) -> str:
    if not name:
        return "SGDRegressor"
    stripped = name.strip()
    if stripped in ("SGDRegressor", "SGDRegressor-PA"):
        return stripped
    lowered = stripped.lower()
    if lowered == "xgboost":
        return "SGDRegressor"
    if lowered == "lightgbm":
        return "SGDRegressor-PA"
    return "SGDRegressor"


def _build_response(model: str, event_type: str, risk_score: int, confidence: float, reason: str) -> EventClassifyResponse:
    return EventClassifyResponse(
        modelName=model,
        predictedType=event_type,
        predictedSeverity=severity_from_risk_score(risk_score),
        confidenceScore=confidence,
        riskScore=risk_score,
        aiReason=reason,
    )


def classify_severity(req: EventClassifyRequest) -> EventClassifyResponse:
    event_type = req.eventType or "alert"
    model = _normalize_model_name(req.model)

    try:
        risk, confidence, resolved_model = predict_risk_score(req, model)
        return _build_response(
            resolved_model, event_type, risk, confidence,
            f"{resolved_model} 온라인 모델 위험 점수 예측",
        )
    except Exception:
        risk, reason = rule_risk_score(req)
        return _build_response(model, event_type, risk, 0.78, reason)
