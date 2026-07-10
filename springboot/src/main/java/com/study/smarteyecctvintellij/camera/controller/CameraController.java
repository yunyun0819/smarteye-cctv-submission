package com.study.smarteyecctvintellij.camera.controller;

import com.study.smarteyecctvintellij.camera.service.CameraService;
import com.study.smarteyecctvintellij.camera.vo.CameraAiConfigRequest;
import com.study.smarteyecctvintellij.camera.vo.CameraRegisterRequest;
import com.study.smarteyecctvintellij.camera.vo.CameraResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/cameras")
@RequiredArgsConstructor
public class CameraController {

    private final CameraService cameraService;
    private final RestTemplate restTemplate;

    @Value("${vision.server-url}")
    private String visionServerUrl;

    @GetMapping
    public ResponseEntity<List<CameraResponse>> getCameras(Authentication authentication) {
        String userId = authentication.getName();
        return ResponseEntity.ok(cameraService.getCamerasByUser(userId));
    }

    @PostMapping
    public ResponseEntity<CameraResponse> registerCamera(
            @RequestBody CameraRegisterRequest request,
            Authentication authentication) {
        String userId = authentication.getName();
        return ResponseEntity.ok(cameraService.registerCamera(userId, request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<CameraResponse> updateCamera(
            @PathVariable Long id,
            @RequestBody CameraRegisterRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(cameraService.updateCamera(authentication.getName(), id, request));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<Void> updateCameraStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> body,
            Authentication authentication) {
        String status = body.get("status");
        if (status == null) return ResponseEntity.badRequest().build();
        cameraService.updateCameraStatus(authentication.getName(), id, status);
        return ResponseEntity.ok().build();
    }

    /** 카메라 삭제 — 소프트 삭제(c_deleted_at)로 처리, 과거 이벤트/알림 기록은 그대로 보존 */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteCamera(@PathVariable Long id, Authentication authentication) {
        cameraService.deleteCamera(authentication.getName(), id);
        return ResponseEntity.ok().build();
    }

    /** entry_log(가상선/페어링)·illegal_parking(폴리곤/임계시간) 등 옵션별 부가 설정(ca_config) 저장 */
    @PatchMapping("/{id}/ai-config")
    public ResponseEntity<Void> updateAiConfig(
            @PathVariable Long id,
            @RequestBody CameraAiConfigRequest request,
            Authentication authentication) {
        cameraService.updateAiConfig(authentication.getName(), id, request);
        return ResponseEntity.ok().build();
    }

    /**
     * 번호판 인식 최신 결과 폴링 — 전체 카메라 {cameraId: {plate, confidence}}.
     * 실제 캡처/추론은 FastAPI(비전 파이프라인)가 담당하므로 그쪽 결과를 그대로 프록시한다.
     */
    @GetMapping("/lpr/latest")
    public ResponseEntity<Map<String, Object>> getLprLatest() {
        try {
            Map<String, Object> result = restTemplate.getForObject(visionServerUrl + "/ai/lpr/latest", Map.class);
            return ResponseEntity.ok(result != null ? result : Map.of());
        } catch (RestClientException e) {
            log.warn("FastAPI 비전 서버({}) 응답 실패: {}", visionServerUrl, e.getMessage());
            return ResponseEntity.ok(Map.of());
        }
    }

    /**
     * 전체 카메라 최신 AI 검출 박스(백분율 좌표) 폴링 — CCTV 타일 오버레이용.
     * {cameraId: {boxes: [{x,y,w,h,label,kind,alert}], ts}} 형태를 FastAPI에서 그대로 프록시한다.
     */
    @GetMapping("/detections/latest")
    public ResponseEntity<Map<String, Object>> getDetectionsLatest() {
        try {
            Map<String, Object> result = restTemplate.getForObject(visionServerUrl + "/ai/detections/latest", Map.class);
            return ResponseEntity.ok(result != null ? result : Map.of());
        } catch (RestClientException e) {
            log.warn("FastAPI 비전 서버({}) 응답 실패: {}", visionServerUrl, e.getMessage());
            return ResponseEntity.ok(Map.of());
        }
    }
}
