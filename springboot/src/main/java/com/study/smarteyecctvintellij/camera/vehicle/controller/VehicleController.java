package com.study.smarteyecctvintellij.camera.vehicle.controller;

import com.study.smarteyecctvintellij.camera.vehicle.service.VehicleService;
import com.study.smarteyecctvintellij.camera.vehicle.vo.RegularVehicleRequest;
import com.study.smarteyecctvintellij.camera.vehicle.vo.RegularVehicleResponse;
import com.study.smarteyecctvintellij.camera.vehicle.vo.VehicleBlacklistRequest;
import com.study.smarteyecctvintellij.camera.vehicle.vo.VehicleBlacklistResponse;
import com.study.smarteyecctvintellij.camera.vehicle.vo.VehicleEntryLogResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/vehicles")
@RequiredArgsConstructor
public class VehicleController {

    private final VehicleService vehicleService;

    @GetMapping
    public ResponseEntity<List<VehicleEntryLogResponse>> getEntryLogs(
            Authentication authentication,
            @RequestParam(required = false) String plate) {
        String userId = authentication.getName();
        return ResponseEntity.ok(vehicleService.getEntryLogs(userId, plate));
    }

    @GetMapping("/blacklist")
    public ResponseEntity<List<VehicleBlacklistResponse>> getBlacklist(Authentication authentication) {
        String userId = authentication.getName();
        return ResponseEntity.ok(vehicleService.getBlacklist(userId));
    }

    @PostMapping("/blacklist")
    public ResponseEntity<VehicleBlacklistResponse> addBlacklist(
            Authentication authentication,
            @RequestBody VehicleBlacklistRequest request) {
        String userId = authentication.getName();
        return ResponseEntity.ok(vehicleService.addBlacklist(userId, request));
    }

    @DeleteMapping("/blacklist/{id}")
    public ResponseEntity<Void> removeBlacklist(Authentication authentication, @PathVariable Long id) {
        String userId = authentication.getName();
        vehicleService.removeBlacklist(userId, id);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/regular")
    public ResponseEntity<List<RegularVehicleResponse>> getRegular(Authentication authentication) {
        String userId = authentication.getName();
        return ResponseEntity.ok(vehicleService.getRegular(userId));
    }

    @PostMapping("/regular")
    public ResponseEntity<RegularVehicleResponse> addRegular(
            Authentication authentication,
            @RequestBody RegularVehicleRequest request) {
        String userId = authentication.getName();
        return ResponseEntity.ok(vehicleService.addRegular(userId, request));
    }

    @DeleteMapping("/regular/{id}")
    public ResponseEntity<Void> removeRegular(Authentication authentication, @PathVariable Long id) {
        String userId = authentication.getName();
        vehicleService.removeRegular(userId, id);
        return ResponseEntity.ok().build();
    }
}
