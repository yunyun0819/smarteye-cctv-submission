package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;

@Data
public class AiFilterResponseVO {
    private double score;      // 중요도 점수 (riskScore/100, 0.0 ~ 1.0)
    private boolean recommend; // 알림 전송 권장 여부
    private String message;    // AI 분류 사유 (aiReason)
    private String level;      // LOW / MEDIUM / HIGH / CRITICAL (알림 priority에 매핑)
}
