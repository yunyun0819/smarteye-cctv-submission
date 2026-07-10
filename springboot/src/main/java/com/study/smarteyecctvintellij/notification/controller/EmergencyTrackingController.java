package com.study.smarteyecctvintellij.notification.controller;

import com.study.smarteyecctvintellij.common.vo.DataVO;
import com.study.smarteyecctvintellij.notification.service.EmergencyTrackingService;
import com.study.smarteyecctvintellij.notification.vo.EmergencyCaseVO;
import com.study.smarteyecctvintellij.notification.vo.EmergencyLocationHistoryVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/emergency")
@RequiredArgsConstructor
public class EmergencyTrackingController {

    private final EmergencyTrackingService emergencyTrackingService;

    private Long getUserId() {
        String principal = (String) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return Long.parseLong(principal);
    }

    // GET /api/emergency/cases - 내 응급 사건 목록 조회 (최신순)
    @GetMapping("/cases")
    public ResponseEntity<DataVO> getCases() {
        Long userId = getUserId();
        List<EmergencyCaseVO> cases = emergencyTrackingService.getCasesByUserId(userId);
        return ResponseEntity.ok(new DataVO(true, "응급 사건 목록 조회 성공", cases));
    }

    // GET /api/emergency/cases/{caseId}/history - 사건별 위치 이력 조회 (동선 파악, 본인 사건만)
    @GetMapping("/cases/{caseId}/history")
    public ResponseEntity<DataVO> getHistory(@PathVariable Long caseId) {
        Long userId = getUserId();
        List<EmergencyLocationHistoryVO> history = emergencyTrackingService.getHistoryByCaseId(userId, caseId);
        return ResponseEntity.ok(new DataVO(true, "위치 이력 조회 성공", history));
    }

    // GET /api/emergency/cases/for-notification/{notificationId} - 알림 상세 모달용 사건 조회 (없으면 data=null)
    @GetMapping("/cases/for-notification/{notificationId}")
    public ResponseEntity<DataVO> getCaseForNotification(@PathVariable Long notificationId) {
        Long userId = getUserId();
        EmergencyCaseVO caseVO = emergencyTrackingService.getCaseForNotification(userId, notificationId);
        return ResponseEntity.ok(new DataVO(true, "응급 사건 조회 성공", caseVO));
    }

    // PATCH /api/emergency/cases/{caseId}/resolve - 사건 종료 처리 (본인 사건만)
    @PatchMapping("/cases/{caseId}/resolve")
    public ResponseEntity<DataVO> resolveCase(@PathVariable Long caseId) {
        Long userId = getUserId();
        boolean result = emergencyTrackingService.resolveCase(userId, caseId);
        return ResponseEntity.ok(new DataVO(result, result ? "사건 종료 처리 성공" : "사건 종료 처리 실패", null));
    }
}
