/** [김도희] 프론트 이벤트 로그 목록 카드용 DTO (type, color, label, camera, severity 등) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class EventLogListDto {
    private Long id;
    private String type;
    private String color;
    private String label;
    private String camera;
    private Long cameraId;
    private String time;
    private String date;
    private String severity;
    /** el_status — 미처리 / 처리완료 */
    private String status;
}
