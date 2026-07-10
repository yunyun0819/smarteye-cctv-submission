package com.study.smarteyecctvintellij.eventlog.util;

import java.util.Locale;

/**
 * [김도희] 이벤트 심각도 공통 유틸
 * 위험 점수(0~100)를 4단계 한글 라벨로 변환하고, DB/API 간 코드를 정규화한다.
 * 구버전 3단계(정보/주의/위험) 데이터도 호환 처리한다.
 *
 * <p>구간: 0~25 정상, 26~50 주의, 51~75 경고, 76~100 위험</p>
 */
public final class EventSeverityUtil {

    private EventSeverityUtil() {
    }

    /** 위험 점수 → DB 저장용 한글 심각도 (정상/주의/경고/위험) */
    public static String fromRiskScore(int riskScore) {
        int score = Math.max(0, Math.min(100, riskScore));
        if (score <= 25) {
            return "정상";
        }
        if (score <= 50) {
            return "주의";
        }
        if (score <= 75) {
            return "경고";
        }
        return "위험";
    }

    /** DB 한글·영문 코드 → 프론트 API 코드 (normal/caution/warning/danger) */
    public static String toApiCode(String severity) {
        if (severity == null) {
            return "normal";
        }
        return switch (severity.toLowerCase(Locale.ROOT)) {
            case "normal", "info", "정상", "정보" -> "normal";
            case "caution", "주의" -> "caution";
            case "warning", "경고" -> "warning";
            case "danger", "high", "위험" -> "danger";
            default -> severity;
        };
    }

    /** 다양한 입력값을 표준 한글 라벨(정상/주의/경고/위험)로 통일 */
    public static String normalizeLabel(String severity) {
        if (severity == null || severity.isBlank()) {
            return "정상";
        }
        return switch (severity.toLowerCase(Locale.ROOT)) {
            case "info", "low", "normal", "정보", "정상" -> "정상";
            case "medium", "caution", "주의" -> "주의";
            case "warning", "경고" -> "경고";
            case "danger", "high", "위험" -> "위험";
            default -> severity;
        };
    }

    /** NMS 대표 이벤트 선정 시 심각도 우선순위 (높을수록 위험, 1=정상 ~ 4=위험) */
    public static int severityRank(String severity) {
        String label = normalizeLabel(severity);
        return switch (label) {
            case "위험" -> 4;
            case "경고" -> 3;
            case "주의" -> 2;
            default -> 1;
        };
    }
}
