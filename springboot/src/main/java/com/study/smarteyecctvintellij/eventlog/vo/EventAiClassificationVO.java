/** [김도희] event_ai_classification 테이블 INSERT용 VO (AI 분류 결과 저장) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
public class EventAiClassificationVO {
    private Long classificationId;
    private Long eventId;
    private String aiModelName;
    private String predictedType;
    private String predictedSeverity;
    private BigDecimal confidenceScore;
    private Integer riskScore;
    private String aiReason;
    private LocalDateTime classifiedAt;
}
