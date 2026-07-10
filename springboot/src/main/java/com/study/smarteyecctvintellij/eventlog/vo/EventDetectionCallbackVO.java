/** [김도희] POST /api/events/detection-callback 요청 body (Python AI / CCTV 감지 콜백) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

@Data
public class EventDetectionCallbackVO {
    private Long cameraId;
    private Double confidence;
    private String eventType;
    private String locationName;
    private String sourceName;
    private String imageUrl;
    private String videoUrl;
    private String plateNumber;
    private String vehicleType;
    private String vehicleColor;
    private String isBlacklist;
}
