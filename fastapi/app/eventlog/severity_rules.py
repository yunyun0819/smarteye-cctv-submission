"""규칙 기반 위험 점수 — 온라인 학습 라벨·API 폴백용"""

from app.eventlog.schemas import EventClassifyRequest


def rule_risk_score(req: EventClassifyRequest) -> tuple[int, str]:
    event_type = req.eventType or "alert"
    blacklist = (req.isBlacklist or "N").upper() == "Y"
    night = req.hour >= 22 or req.hour < 6
    repeat = req.frequency1h >= 3

    if blacklist:
        return 92, "블랙리스트 차량 감지"
    if event_type in ("alert", "shield"):
        risk = 82 if (repeat or night) else 68
        reason = "동일 유형 반복 발생" if repeat else "경보 이벤트 감지"
        return risk, reason
    if event_type == "vehicle":
        return 20, "일반 차량 통과"
    risk = 55 if night else 18
    reason = "야간 인원 감지" if night else "일반 이벤트"
    return risk, reason
