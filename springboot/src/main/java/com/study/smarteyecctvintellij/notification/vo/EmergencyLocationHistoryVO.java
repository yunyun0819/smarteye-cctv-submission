package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;
import java.time.LocalDateTime;

@Data
public class EmergencyLocationHistoryVO {
    private Long          historyId;
    private Long          caseId;
    private Long          cameraId;
    private Long          trackId;     // BoT-SORT ReID 트래킹 ID
    private String        eventType;
    private Double        confidence;
    private String        snapshotUrl;
    private LocalDateTime detectedAt;

    // 표시용 (camera 테이블 JOIN, 카메라 삭제 시 null)
    private String        cameraName;
    private String        locationName;
}
