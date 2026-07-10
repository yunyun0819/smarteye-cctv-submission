/** GET /api/vehicles 응답 — 프론트 VehicleManagement.jsx "출입 기록" 탭이 기대하는 필드 형태 */
package com.study.smarteyecctvintellij.camera.vehicle.vo;

import lombok.Data;

@Data
public class VehicleEntryLogResponse {
    private Long id;
    private String time;
    private String date;
    private String camera;
    private Long cameraId;
    private String plate;
    private String status;
    private Boolean isBlacklist;
    private Boolean isRegular;
}
