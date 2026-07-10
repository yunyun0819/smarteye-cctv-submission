/** [김도희] 상세 모달용 VO (event_log + AI분류 + 차량정보 + 중복그룹 JOIN 결과) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
public class EventLogDetailVO {
    private Long eventId;
    private Long cameraId;
    private String eventTypeCode;
    private String eventTypeName;
    private String eventTypeDescription;
    private String eventTypeUseYn;
    private LocalDateTime eventTypeCreatedAt;
    private String severity;
    private String severityLabel;
    private String status;
    private String eventTitle;
    private String eventMessage;
    private String locationName;
    private String sourceName;
    private String imageUrl;
    private String videoUrl;
    private LocalDateTime detectedAt;
    private LocalDateTime createdAt;
    private String isDuplicate;
    private Long duplicateGroupId;
    private Integer duplicateCount;
    private Long mainEventId;
    private String duplicateGroupEventTypeCode;
    private String duplicateGroupLocationName;
    private LocalDateTime duplicateFirstDetectedAt;
    private LocalDateTime duplicateLastDetectedAt;
    private LocalDateTime duplicateGroupCreatedAt;

    private String plateNumber;
    private String vehicleType;
    private String vehicleColor;
    private String isBlacklist;

    private String aiModelName;
    private String predictedType;
    private String predictedSeverity;
    private BigDecimal confidenceScore;
    private Integer riskScore;
    private String aiReason;
    private LocalDateTime classifiedAt;
}
