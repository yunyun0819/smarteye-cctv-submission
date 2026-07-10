/** [김도희] event_duplicate_group 테이블 INSERT용 VO (NMS 중복 그룹) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class EventDuplicateGroupVO {
    private Long duplicateGroupId;
    private Long mainEventId;
    private Integer duplicateCount;
    private String eventTypeCode;
    private String locationName;
    private LocalDateTime firstDetectedAt;
    private LocalDateTime lastDetectedAt;
    private LocalDateTime createdAt;
}
