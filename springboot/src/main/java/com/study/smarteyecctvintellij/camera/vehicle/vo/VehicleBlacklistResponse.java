/** /api/vehicles/blacklist 응답 — 프론트 VehicleManagement.jsx "블랙리스트 관리" 탭이 기대하는 필드 형태 */
package com.study.smarteyecctvintellij.camera.vehicle.vo;

import lombok.Data;

@Data
public class VehicleBlacklistResponse {
    private Long id;
    private String plate;
    private String reason;
    private String addedDate;
    private String addedBy;
    private Integer hits;
}
