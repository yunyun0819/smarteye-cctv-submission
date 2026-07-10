/** [김도희] POST /api/events/ingest 요청 body (이벤트 등록 + 자동 분류 파이프라인 입력) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class EventIngestRequestVO {
    private Long cameraId;
    private String eventTypeCode;
    private String eventTitle;
    private String eventMessage;
    private String locationName;
    private String sourceName;
    private String imageUrl;
    private String videoUrl;
    private LocalDateTime detectedAt;
    private String plateNumber;
    private String vehicleType;
    private String vehicleColor;
    private String isBlacklist;
    private String aiModel;
    private int frequency1h;
    private Double confidence;
}
