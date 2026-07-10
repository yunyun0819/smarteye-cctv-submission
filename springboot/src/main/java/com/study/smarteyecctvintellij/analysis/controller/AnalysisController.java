package com.study.smarteyecctvintellij.analysis.controller;

import com.study.smarteyecctvintellij.analysis.service.AnalysisService;
import com.study.smarteyecctvintellij.analysis.vo.CameraUtilizationResponse;
import com.study.smarteyecctvintellij.analysis.vo.DetectionResponse;
import com.study.smarteyecctvintellij.analysis.vo.PersonHourlyResponse;
import com.study.smarteyecctvintellij.analysis.vo.VehicleHourlyResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

@RestController
@RequestMapping("/api/analysis")
@RequiredArgsConstructor
public class AnalysisController {

    private final AnalysisService analysisService;

    @GetMapping("/persons")
    public ResponseEntity<List<PersonHourlyResponse>> getPersons(
            Authentication authentication,
            @RequestParam(defaultValue = "day") String period) {
        return ResponseEntity.ok(analysisService.getHourlyPersons(authentication.getName(), period));
    }

    @GetMapping("/vehicles")
    public ResponseEntity<List<VehicleHourlyResponse>> getVehicles(
            Authentication authentication,
            @RequestParam(defaultValue = "day") String period) {
        return ResponseEntity.ok(analysisService.getHourlyVehicles(authentication.getName(), period));
    }

    @GetMapping("/utilization")
    public ResponseEntity<List<CameraUtilizationResponse>> getUtilization(
            Authentication authentication,
            @RequestParam(defaultValue = "day") String period) {
        return ResponseEntity.ok(analysisService.getUtilization(authentication.getName(), period));
    }

    @GetMapping("/detections")
    public ResponseEntity<List<DetectionResponse>> getDetections(Authentication authentication) {
        return ResponseEntity.ok(analysisService.getRecentDetections(authentication.getName()));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportReportCsv(
            Authentication authentication,
            @RequestParam(defaultValue = "day") String period) {
        byte[] csv = analysisService.exportReportCsv(authentication.getName(), period);
        String fileName = "report_" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss")) + ".csv";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileName + "\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }
}
