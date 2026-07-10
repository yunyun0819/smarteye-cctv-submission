"""[김도희] 분류 요청 → ML 입력 특성 벡터 변환"""

from app.eventlog.schemas import EventClassifyRequest

EVENT_TYPES = ("person", "vehicle", "alert", "shield")


def build_feature_vector(req: EventClassifyRequest) -> list[float]:
    event_type = (req.eventType or "alert").lower()
    hour = max(0, min(23, int(req.hour)))
    frequency = max(0, min(20, int(req.frequency1h))) / 20.0
    blacklist = 1.0 if (req.isBlacklist or "N").upper() == "Y" else 0.0
    night = 1.0 if hour >= 22 or hour < 6 else 0.0

    type_flags = [1.0 if event_type == t else 0.0 for t in EVENT_TYPES]
    return type_flags + [hour / 23.0, frequency, blacklist, night]
