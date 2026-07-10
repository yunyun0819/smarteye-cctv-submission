/** camera_vehicle_blacklist 테이블 매핑 VO */
package com.study.smarteyecctvintellij.camera.vehicle.vo;

import lombok.Data;

import java.time.LocalDate;

@Data
public class VehicleBlacklistVO {
    private Long cvbId;
    private String uId;
    private String plateText;
    private String reason;
    private String addedBy;
    private LocalDate addedAt;
    private Integer hitCount;
}
