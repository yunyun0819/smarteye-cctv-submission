/** [김도희] CSV 다운로드 이력 저장 VO (event_export_history 테이블) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class EventExportHistoryVO {
    private Long exportId;
    private Long userId;
    private String fileName;
    private String filterCondition;
    private Integer exportedCount;
    private LocalDateTime exportedAt;
}
