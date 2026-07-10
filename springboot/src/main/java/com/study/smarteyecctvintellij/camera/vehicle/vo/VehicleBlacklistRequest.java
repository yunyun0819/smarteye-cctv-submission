/** POST /api/vehicles/blacklist 요청 body */
package com.study.smarteyecctvintellij.camera.vehicle.vo;

import lombok.Data;

@Data
public class VehicleBlacklistRequest {
    private String plate;
    private String reason;
    private String addedBy;
}
