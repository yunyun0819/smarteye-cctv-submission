/**
 * [김도희] 이벤트 로그 REST API 컨트롤러
 * - GET  /api/events              목록·필터·페이지네이션
 * - GET  /api/events/stats         KPI 통계
 * - GET  /api/events/count/today/severity  마이페이지 "오늘 위험도 현황" (low/medium/high/critical)
 * - GET  /api/events/export        CSV 다운로드
 * - GET  /api/events/export/history CSV 다운로드 이력
 * - GET  /api/events/{id}          상세 모달
 * - PATCH /api/events/{id}/status  처리완료
 * - POST /api/events/ingest        이벤트 등록 + AI분류 + NMS
 * - POST /api/events/detection-callback  AI/CCTV 감지 콜백 (JWT 불필요)
 * - POST /api/events/{id}/classify AI 재분류
 * - POST /api/events/classify/pending    미분류 일괄 분류
 * - POST /api/events/migrate-severity   구버전 심각도 일회성 마이그레이션
 */
package com.study.smarteyecctvintellij.eventlog.controller;

import com.study.smarteyecctvintellij.common.vo.DataVO;
import com.study.smarteyecctvintellij.eventlog.service.EventClassificationService;
import com.study.smarteyecctvintellij.eventlog.service.EventDetectionBridgeService;
import com.study.smarteyecctvintellij.eventlog.service.EventIngestService;
import com.study.smarteyecctvintellij.eventlog.service.EventLogService;
import com.study.smarteyecctvintellij.eventlog.service.EventNmsService;
import com.study.smarteyecctvintellij.eventlog.service.EventSeverityMigrationService;
import com.study.smarteyecctvintellij.eventlog.vo.EventDetectionCallbackVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventIngestRequestVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogFilterVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogStatsVO;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/events")
@RequiredArgsConstructor
public class EventLogController {

    private final EventLogService eventLogService;
    private final EventIngestService eventIngestService;
    private final EventClassificationService classificationService;
    private final EventNmsService nmsService;
    private final EventDetectionBridgeService detectionBridgeService;
    private final EventSeverityMigrationService severityMigrationService;

    private Long getUserId() {
        String principal = (String) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return Long.parseLong(principal);
    }

    @GetMapping
    public ResponseEntity<DataVO> getEventList(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String severity,
            @RequestParam(required = false) Long cameraId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "8") int size
    ) {
        EventLogFilterVO filter = buildFilter(type, severity, cameraId);
        return ResponseEntity.ok(new DataVO(true, "이벤트 목록 조회 성공",
                eventLogService.getEventList(filter, page, size)));
    }

    @GetMapping("/stats")
    public ResponseEntity<DataVO> getEventStats(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String severity,
            @RequestParam(required = false) Long cameraId
    ) {
        return ResponseEntity.ok(new DataVO(true, "이벤트 통계 조회 성공",
                eventLogService.getEventStats(buildFilter(type, severity, cameraId))));
    }

    @GetMapping("/count/today/severity")
    public ResponseEntity<DataVO> getTodaySeverityCount() {
        LocalDate today = LocalDate.now();
        EventLogFilterVO filter = new EventLogFilterVO();
        filter.setUserId(getUserId());
        filter.setFrom(today.atStartOfDay());
        filter.setTo(today.plusDays(1).atStartOfDay());

        EventLogStatsVO stats = eventLogService.getEventStats(filter);
        Map<String, Integer> result = new LinkedHashMap<>();
        result.put("low", stats.getNormalCount());
        result.put("medium", stats.getCautionCount());
        result.put("high", stats.getWarningCount());
        result.put("critical", stats.getDangerCount());

        return ResponseEntity.ok(new DataVO(true, "오늘 위험도 현황 조회 성공", result));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportEventsCsv(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String severity,
            @RequestParam(required = false) Long cameraId
    ) {
        EventLogFilterVO filter = buildFilter(type, severity, cameraId);
        byte[] csv = eventLogService.exportEventsCsv(filter, getUserId());
        String fileName = "event_log_" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss")) + ".csv";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileName + "\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }

    @GetMapping("/export/history")
    public ResponseEntity<DataVO> getExportHistory() {
        return ResponseEntity.ok(new DataVO(true, "CSV보내기 이력 조회 성공",
                eventLogService.getExportHistory(getUserId())));
    }

    @PostMapping("/ingest")
    public ResponseEntity<DataVO> ingestEvent(@RequestBody EventIngestRequestVO request) {
        try {
            return ResponseEntity.ok(new DataVO(true, "이벤트 등록 및 자동 분류 완료",
                    eventIngestService.ingest(request)));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(new DataVO(false, e.getMessage(), null));
        }
    }

    @PostMapping("/detection-callback")
    public ResponseEntity<DataVO> detectionCallback(@RequestBody EventDetectionCallbackVO callback) {
        try {
            var outcome = detectionBridgeService.handleDetection(callback);
            if (outcome.result() == null) {
                String message = switch (outcome.skipReason()) {
                    case LOW_CONFIDENCE -> "신뢰도 미달로 이벤트 로그 생략";
                    case FALL_NOT_REGISTERED -> "낙상/응급상황 감지 미등록 카메라로 이벤트 로그 생략";
                };
                return ResponseEntity.ok(new DataVO(true, message, null));
            }
            return ResponseEntity.ok(new DataVO(true, "감지 이벤트 등록 완료", outcome.result()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(new DataVO(false, e.getMessage(), null));
        }
    }

    @PostMapping("/classify/pending")
    public ResponseEntity<DataVO> classifyPending(
            @RequestParam(required = false) String model
    ) {
        int count = classificationService.classifyPendingEvents(model);
        return ResponseEntity.ok(new DataVO(true, "미분류 이벤트 자동 분류 완료", count));
    }

    @PostMapping("/nms/process")
    public ResponseEntity<DataVO> processNms(
            @RequestParam(required = false) Long eventId
    ) {
        if (eventId != null) {
            EventNmsService.NmsProcessResult result = nmsService.process(eventId);
            return ResponseEntity.ok(new DataVO(true, "NMS 중복 처리 완료", result));
        }
        int count = nmsService.processRecentUnprocessed();
        return ResponseEntity.ok(new DataVO(true, "최근 이벤트 NMS 일괄 처리 완료", count));
    }

    @PostMapping("/migrate-severity")
    public ResponseEntity<DataVO> migrateSeverity() {
        var result = severityMigrationService.migrate();
        return ResponseEntity.ok(new DataVO(true,
                "심각도 4단계 마이그레이션 완료",
                result));
    }

    @PostMapping("/{eventId}/classify")
    public ResponseEntity<DataVO> classifyEvent(
            @PathVariable Long eventId,
            @RequestParam(required = false) String model
    ) {
        try {
            return ResponseEntity.ok(new DataVO(true, "이벤트 AI 분류 완료",
                    classificationService.classifyEvent(eventId, model)));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(new DataVO(false, e.getMessage(), null));
        }
    }

    @GetMapping("/{eventId}")
    public ResponseEntity<DataVO> getEventDetail(@PathVariable Long eventId) {
        return ResponseEntity.ok(new DataVO(true, "이벤트 상세 조회 성공",
                eventLogService.getEventDetail(eventId)));
    }

    @PatchMapping("/{eventId}/status")
    public ResponseEntity<DataVO> updateEventStatus(
            @PathVariable Long eventId,
            @RequestParam(defaultValue = "처리완료") String status
    ) {
        boolean result = eventLogService.updateEventStatus(eventId, status);
        return ResponseEntity.ok(new DataVO(result, result ? "처리 상태 변경 성공" : "처리 상태 변경 실패", null));
    }

    private EventLogFilterVO buildFilter(String type, String severity, Long cameraId) {
        EventLogFilterVO filter = new EventLogFilterVO();
        filter.setType(type);
        filter.setSeverity(severity);
        filter.setCameraId(cameraId);
        filter.setUserId(getUserId());
        return filter;
    }
}
