"""camera_ai.ca_config(JSON 문자열) 파싱 (CaConfigVO.java 포팅).

파싱 실패/None/빈 문자열이면 예외 없이 빈 객체를 반환한다 (Java와 동일 계약).
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, ValidationError


class Point(BaseModel):
    model_config = ConfigDict(extra="ignore")
    x: float | None = None
    y: float | None = None


class CaConfig(BaseModel):
    model_config = ConfigDict(extra="ignore")
    mode: str | None = None
    pairCameraId: int | None = None
    direction: str | None = None
    line: list[Point] | None = None
    zone: list[Point] | None = None
    thresholdSeconds: int | None = None
    thresholdRatio: float | None = None  # 혼잡도(crowd) 임계 비율(0~100%)


def parse_ca_config(raw: str | None) -> CaConfig:
    if not raw or not raw.strip():
        return CaConfig()
    try:
        return CaConfig.model_validate_json(raw)
    except (ValueError, ValidationError):
        return CaConfig()
