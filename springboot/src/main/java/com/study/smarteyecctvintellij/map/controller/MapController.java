package com.study.smarteyecctvintellij.map.controller;

import com.study.smarteyecctvintellij.map.service.MapService;
import com.study.smarteyecctvintellij.map.vo.MapFloorRequest;
import com.study.smarteyecctvintellij.map.vo.MapFloorResponse;
import com.study.smarteyecctvintellij.map.vo.MapPlacementRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/map/floors")
@RequiredArgsConstructor
public class MapController {

    private final MapService mapService;

    // 내 도면 목록 조회
    @GetMapping
    public ResponseEntity<List<MapFloorResponse>> getFloors(Authentication authentication) {
        String userId = authentication.getName();
        return ResponseEntity.ok(mapService.getFloors(userId));
    }

    // 도면 생성
    @PostMapping
    public ResponseEntity<MapFloorResponse> createFloor(
            @RequestBody MapFloorRequest request,
            Authentication authentication) {
        String userId = authentication.getName();
        return ResponseEntity.ok(mapService.createFloor(userId, request));
    }

    // 도면 수정 (이름 / 이미지)
    @PutMapping("/{id}")
    public ResponseEntity<MapFloorResponse> updateFloor(
            @PathVariable Long id,
            @RequestBody MapFloorRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(mapService.updateFloor(authentication.getName(), id, request));
    }

    // 도면 삭제 (배치 정보 CASCADE 삭제)
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteFloor(@PathVariable Long id, Authentication authentication) {
        mapService.deleteFloor(authentication.getName(), id);
        return ResponseEntity.ok().build();
    }

    // 특정 층 카메라 배치 조회
    @GetMapping("/{id}/placements")
    public ResponseEntity<List<MapPlacementRequest.PlacementItem>> getPlacements(
            @PathVariable Long id,
            Authentication authentication) {
        return ResponseEntity.ok(mapService.getPlacements(authentication.getName(), id));
    }

    // 카메라 배치 일괄 저장
    @PostMapping("/{id}/placements")
    public ResponseEntity<Map<String, Boolean>> savePlacements(
            @PathVariable Long id,
            @RequestBody MapPlacementRequest request,
            Authentication authentication) {
        mapService.savePlacements(authentication.getName(), id, request.getItems());
        return ResponseEntity.ok(Map.of("success", true));
    }
}
