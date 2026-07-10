/** camera_regular_vehicle 테이블 매핑 VO (정기/입주민 차량) */
package com.study.smarteyecctvintellij.camera.vehicle.vo;

import lombok.Data;

import java.time.LocalDate;

@Data
public class RegularVehicleVO {
    private Long crvId;
    private String uId;
    private String plateText;
    private String ownerName;
    private String memo;
    private String addedBy;
    private LocalDate addedAt;
}
