/** /api/vehicles/regular 응답 — VehicleManagement.jsx "정기차량 관리" 탭이 기대하는 필드 형태 */
package com.study.smarteyecctvintellij.camera.vehicle.vo;

import lombok.Data;

@Data
public class RegularVehicleResponse {
    private Long id;
    private String plate;
    private String ownerName;
    private String memo;
    private String addedDate;
    private String addedBy;
}
