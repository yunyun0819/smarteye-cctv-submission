/** [김도희] ingest / detection-callback 처리 결과 응답 (eventId, severity, duplicate, classification) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

@Data
public class EventProcessResultVO {
    private Long eventId;
    private String severity;
    private boolean duplicate;
    private Long duplicateGroupId;
    private EventClassificationResultVO classification;
}
