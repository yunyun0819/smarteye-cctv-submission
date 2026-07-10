package com.study.smarteyecctvintellij.notification.controller;

import com.study.smarteyecctvintellij.common.vo.DataVO;
import com.study.smarteyecctvintellij.notification.mapper.NotificationMapper;
import com.study.smarteyecctvintellij.notification.service.AiFilterService;
import com.study.smarteyecctvintellij.notification.service.NotificationService;
import com.study.smarteyecctvintellij.notification.service.SseNotificationService;
import com.study.smarteyecctvintellij.notification.vo.FallDetectStartVO;
import com.study.smarteyecctvintellij.notification.vo.FallEventCallbackVO;
import com.study.smarteyecctvintellij.notification.vo.NotificationDto;
import com.study.smarteyecctvintellij.notification.vo.TestNotificationRequestVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationMapper notificationMapper;
    private final NotificationService notificationService;
    private final SseNotificationService sseNotificationService;
    private final AiFilterService aiFilterService;

    private Long getUserId() {
        String principal = (String) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return Long.parseLong(principal);
    }

    // GET /api/notifications/stream?token=<jwt>
    // SSE 실시간 알림 스트림 (브라우저 EventSource - 헤더 인증 불가하여 쿼리파라미터 토큰 사용)
    // 이 경로는 SecurityConfig 허용 목록에 있어 무토큰 요청도 여기까지 도달한다 —
    // 익명 principal("anonymousUser")을 그대로 파싱하면 500이 나므로 401로 응답
    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> stream() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        Long userId;
        try {
            userId = Long.parseLong((String) auth.getPrincipal());
        } catch (NumberFormatException | ClassCastException | NullPointerException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(sseNotificationService.subscribe(userId));
    }

    // GET /api/notifications - 알림 목록 조회
    // limit/offset 미지정 시 기존과 동일하게 전체 목록 반환 (알림 드롭다운은 limit=10, 전체 목록 페이지는 limit=20 전달)
    // search/dateFrom/dateTo/category는 전체 목록 페이지 전용 필터(모두 선택) - dateFrom/dateTo는 "yyyy-MM-ddTHH:mm:ss" 형식
    @GetMapping
    public ResponseEntity<DataVO> getNotifications(@RequestParam(required = false) Integer limit,
                                                     @RequestParam(required = false, defaultValue = "0") int offset,
                                                     @RequestParam(required = false) String search,
                                                     @RequestParam(required = false) String dateFrom,
                                                     @RequestParam(required = false) String dateTo,
                                                     @RequestParam(required = false) String category) {
        Long userId = getUserId();
        java.time.LocalDateTime from;
        java.time.LocalDateTime to;
        try {
            from = parseDateTime(dateFrom);
            to = parseDateTime(dateTo);
        } catch (java.time.format.DateTimeParseException e) {
            return ResponseEntity.ok(new DataVO(false, "날짜 형식이 올바르지 않습니다. (예: 2026-07-09T00:00:00)", null));
        }

        List<NotificationDto> list;
        if (limit == null) {
            list = notificationService.getNotifications(userId);
        } else if (search == null && dateFrom == null && dateTo == null && category == null) {
            list = notificationService.getNotifications(userId, limit, offset);
        } else {
            list = notificationService.getNotifications(userId, limit, offset, search, from, to, category);
        }
        return ResponseEntity.ok(new DataVO(true, "알림 목록 조회 성공", list));
    }

    // GET /api/notifications/count/total - 전체 알림 개수 (전체 목록 페이지 페이지네이션용)
    // search/dateFrom/dateTo/category를 함께 전달하면 해당 필터가 적용된 개수를 반환 (getNotifications와 동일 조건 유지 필요)
    @GetMapping("/count/total")
    public ResponseEntity<DataVO> getTotalCount(@RequestParam(required = false) String search,
                                                  @RequestParam(required = false) String dateFrom,
                                                  @RequestParam(required = false) String dateTo,
                                                  @RequestParam(required = false) String category) {
        Long userId = getUserId();
        java.time.LocalDateTime from;
        java.time.LocalDateTime to;
        try {
            from = parseDateTime(dateFrom);
            to = parseDateTime(dateTo);
        } catch (java.time.format.DateTimeParseException e) {
            return ResponseEntity.ok(new DataVO(false, "날짜 형식이 올바르지 않습니다. (예: 2026-07-09T00:00:00)", null));
        }

        int count = (search == null && dateFrom == null && dateTo == null && category == null)
                ? notificationService.getTotalNotificationCount(userId)
                : notificationService.getTotalNotificationCount(userId, search, from, to, category);
        return ResponseEntity.ok(new DataVO(true, "전체 알림 개수 조회 성공", count));
    }

    private java.time.LocalDateTime parseDateTime(String value) {
        return value == null ? null : java.time.LocalDateTime.parse(value);
    }

    // GET /api/notifications/unread - 안읽은 알림 개수
    @GetMapping("/unread")
    public ResponseEntity<DataVO> getUnreadCount() {
        Long userId = getUserId();
        int count = notificationService.getUnreadCount(userId);
        return ResponseEntity.ok(new DataVO(true, "안읽은 알림 개수 조회 성공", count));
    }

    // GET /api/notifications/count/today/priority - 오늘 위험도별 건수
    @GetMapping("/count/today/priority")
    public ResponseEntity<DataVO> getTodayPriorityCount() {
        Long userId = getUserId();
        java.util.Map<String, Object> counts = notificationMapper.countTodayByPriority(userId);
        return ResponseEntity.ok(new DataVO(true, "오늘 위험도별 건수 조회 성공", counts));
    }

    // GET /api/notifications/count/today - 오늘 알림 건수
    @GetMapping("/count/today")
    public ResponseEntity<DataVO> getTodayCount() {
        Long userId = getUserId();
        int count = notificationMapper.countToday(userId);
        return ResponseEntity.ok(new DataVO(true, "오늘 알림 건수 조회 성공", count));
    }

    // GET /api/notifications/count/monthly - 이번 달 알림 건수
    @GetMapping("/count/monthly")
    public ResponseEntity<DataVO> getMonthlyCount() {
        Long userId = getUserId();
        int count = notificationMapper.countMonthly(userId);
        return ResponseEntity.ok(new DataVO(true, "이번 달 알림 건수 조회 성공", count));
    }

    // PATCH /api/notifications/{id}/read - 단건 읽음 처리 (본인 소유만 - 타인 알림이면 실패 응답)
    @PatchMapping("/{id}/read")
    public ResponseEntity<DataVO> markRead(@PathVariable Long id) {
        Long userId = getUserId();
        boolean result = notificationService.markRead(userId, id);
        return ResponseEntity.ok(new DataVO(result, result ? "읽음 처리 성공" : "읽음 처리 실패", null));
    }

    // PATCH /api/notifications/read-all - 전체 읽음 처리
    @PatchMapping("/read-all")
    public ResponseEntity<DataVO> markAllRead() {
        Long userId = getUserId();
        boolean result = notificationService.markAllRead(userId);
        return ResponseEntity.ok(new DataVO(result, result ? "전체 읽음 처리 성공" : "전체 읽음 처리 실패", null));
    }

    // DELETE /api/notifications/{id} - 알림 삭제 (본인 소유만 - 타인 알림이면 실패 응답)
    @DeleteMapping("/{id}")
    public ResponseEntity<DataVO> deleteNotification(@PathVariable Long id) {
        Long userId = getUserId();
        boolean result = notificationService.deleteNotification(userId, id);
        return ResponseEntity.ok(new DataVO(result, result ? "알림 삭제 성공" : "알림 삭제 실패", null));
    }

    // GET /api/notifications/recent - 지도 "이벤트 위치 표시" 전용, 안읽음 우선이 아닌 순수 최신순 (카메라 연결된 것만)
    @GetMapping("/recent")
    public ResponseEntity<DataVO> getRecentWithCamera(@RequestParam(required = false, defaultValue = "30") int limit) {
        Long userId = getUserId();
        List<NotificationDto> list = notificationService.getRecentWithCamera(userId, limit);
        return ResponseEntity.ok(new DataVO(true, "최근 이벤트 조회 성공", list));
    }

    // POST /api/notifications/fall-detect/start - 낙상 감지 시작 (JWT 인증 필요)
    @PostMapping("/fall-detect/start")
    public ResponseEntity<DataVO> startFallDetect(@RequestBody FallDetectStartVO req) {
        boolean result = aiFilterService.startFallDetect(req);
        return ResponseEntity.ok(new DataVO(result, result ? "낙상 감지 시작" : "낙상 감지 시작 실패", null));
    }

    // POST /api/notifications/fall-detect/stop/{cameraId} - 낙상 감지 중지 (JWT 인증 필요)
    @PostMapping("/fall-detect/stop/{cameraId}")
    public ResponseEntity<DataVO> stopFallDetect(@PathVariable Long cameraId) {
        boolean result = aiFilterService.stopFallDetect(cameraId);
        return ResponseEntity.ok(new DataVO(result, result ? "낙상 감지 중지" : "낙상 감지 중지 실패", null));
    }

    // POST /api/notifications/fall-event - Python AI 서버 낙상/발작 감지 콜백 (JWT 인증 없음)
    @PostMapping("/fall-event")
    public ResponseEntity<Void> fallEventCallback(@RequestBody FallEventCallbackVO event) {
        notificationService.processDetectionEvent(event);
        return ResponseEntity.ok().build();
    }

    // POST /api/notifications/test - 알림 설정 테스트 발송 (선택한 감지 유형에 대해 실제 알림 생성 + SSE 전송)
    @PostMapping("/test")
    public ResponseEntity<DataVO> sendTestNotification(@RequestBody TestNotificationRequestVO request) {
        Long userId = getUserId();
        int sent = notificationService.sendTestNotifications(userId, request.getItems(), request.getChannels());
        return ResponseEntity.ok(new DataVO(true, sent + "건 테스트 알림 전송 완료", sent));
    }
}
