/**
 * event_log(etc_event_type_code='vehicle') + camera JOIN(카메라 이름) +
 * camera_regular_vehicle JOIN(정기차량 매칭) 조회 결과 매핑 VO
 */
package com.study.smarteyecctvintellij.camera.vehicle.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class VehicleEntryLogVO {
    private Long eventId;
    private Long cameraId;
    private String cameraName;
    private String plateText;
    private String status;
    private Boolean isBlacklist;
    private Boolean isRegular;
    private Double confidence;
    private LocalDateTime detectedAt;
}
