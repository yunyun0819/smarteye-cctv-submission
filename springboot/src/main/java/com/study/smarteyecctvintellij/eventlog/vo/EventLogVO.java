/** [김도희] event_log 테이블 + event_type_code JOIN 조회 결과 매핑 VO */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class EventLogVO {
    private Long eventId;
    private Long cameraId;
    private Long eventTypeId;
    private String eventTypeCode;
    private String eventTypeName;
    private String severity;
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
    private String plateNumber;
    private String vehicleType;
    private String vehicleColor;
    private String isBlacklist;
    private Double confidence;
}
