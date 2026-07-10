"""
[김도희] 위험 점수(0~100) → 심각도 4단계 변환
구간: 0~25 정상, 26~50 주의, 51~75 경고, 76~100 위험
백엔드 EventSeverityUtil.fromRiskScore()와 동일 규칙
"""


def severity_from_risk_score(risk_score: int) -> str:
    score = max(0, min(100, int(risk_score)))
    if score <= 25:
        return "정상"
    if score <= 50:
        return "주의"
    if score <= 75:
        return "경고"
    return "위험"
