package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;
import java.time.LocalDateTime;

@Data
public class EmergencyCaseVO {
    private Long          caseId;
    private Long          userId;
    private Long          notificationId;
    private String        eventType;
    private Long          cameraId;
    private String        status;          // ACTIVE / RESOLVED
    private LocalDateTime createdAt;
    private LocalDateTime resolvedAt;

    // 표시용 (camera 테이블 JOIN, 카메라 삭제 시 null)
    private String        cameraName;
    private String        locationName;
}
