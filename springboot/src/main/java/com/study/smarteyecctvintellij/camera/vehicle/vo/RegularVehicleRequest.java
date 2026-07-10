/** POST /api/vehicles/regular 요청 body */
package com.study.smarteyecctvintellij.camera.vehicle.vo;

import lombok.Data;

@Data
public class RegularVehicleRequest {
    private String plate;
    private String ownerName;
    private String memo;
    private String addedBy;
}
