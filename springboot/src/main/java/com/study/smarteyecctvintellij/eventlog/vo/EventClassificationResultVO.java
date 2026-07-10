/** [김도희] Python AI 서버 /event/classify 응답 VO (AI 서버 → Spring) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

@Data
public class EventClassificationResultVO {
    private String modelName;
    private String predictedType;
    private String predictedSeverity;
    private double confidenceScore;
    private int riskScore;
    private String aiReason;
}
