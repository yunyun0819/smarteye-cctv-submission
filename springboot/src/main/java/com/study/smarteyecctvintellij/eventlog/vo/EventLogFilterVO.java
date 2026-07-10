/** [김도희] 이벤트 목록/통계 API 필터 조건 (type, severity, cameraId, userId) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class EventLogFilterVO {
    private String type;
    private String severity;
    private Long cameraId;
    private Long userId;
    /** el_detected_at 하한(포함) — 오늘 위험도 현황 등 기간 필터용 */
    private LocalDateTime from;
    /** el_detected_at 상한(미포함) */
    private LocalDateTime to;
}
