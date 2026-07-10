package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.notification.constant.NotificationType;
import com.study.smarteyecctvintellij.notification.mapper.NotificationMapper;
import com.study.smarteyecctvintellij.notification.mapper.NotificationSettingMapper;
import com.study.smarteyecctvintellij.notification.vo.NotificationSettingVO;
import com.study.smarteyecctvintellij.notification.vo.NotificationVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * event_log의 미전환 이벤트(정상 포함 전체 심각도)를 주기적으로 확인해 알림으로 변환한다.
 * 심각도별 발송 여부는 위험도별 알림 설정(RISK_*_WEB)이 결정하므로, 정상 이벤트도 사용자가
 * 원하면(GREEN 웹 알림 ON) 알림을 받을 수 있다. 이미 notifications 테이블에 같은 event_id로
 * 알림이 있으면 대상에서 제외되므로(NotificationMapper.selectUnnotifiedSeverityEvents) 중복 생성되지 않는다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EventSeverityNotificationService {

    private static final String NOTIFICATION_TYPE = "SEVERITY_ALERT";

    private final NotificationMapper notificationMapper;
    private final NotificationSettingMapper notificationSettingMapper;
    private final NotificationSettingService notificationSettingService;
    private final SseNotificationService sseNotificationService;

    // 알림 설정이 꺼져 있어 영영 전환되지 않는 이벤트가 폴링마다 무한히 재조회되는 것을 막기 위한 조회 범위(시간)
    @Value("${notification.severity-poll.max-age-hours:72}")
    private int maxAgeHours;

    @Scheduled(fixedDelayString = "${notification.severity-poll.interval-ms:15000}")
    public void pollAndNotify() {
        LocalDateTime since = LocalDateTime.now().minusHours(maxAgeHours);
        List<Map<String, Object>> events = notificationMapper.selectUnnotifiedSeverityEvents(since);
        if (events.isEmpty()) {
            return;
        }

        int notified = 0;
        for (Map<String, Object> event : events) {
            try {
                if (notify(event)) {
                    notified++;
                }
            } catch (Exception e) {
                log.error("심각도 기반 알림 생성 실패 - eventId: {}", event.get("eventId"), e);
            }
        }
        log.info("심각도 기반 알림 처리 완료 - 대상 {}건 중 {}건 발송", events.size(), notified);
    }

    private boolean notify(Map<String, Object> event) {
        Long userId = toLong(event.get("userId"));
        Long eventId = toLong(event.get("eventId"));
        Long cameraId = toLong(event.get("cameraId"));
        String severity = (String) event.get("severity");
        if (userId == null || eventId == null) {
            return false;
        }

        NotificationSettingVO settingParam = new NotificationSettingVO();
        settingParam.setUserId(userId);
        settingParam.setNotificationType(NOTIFICATION_TYPE);
        NotificationSettingVO setting = notificationSettingMapper.selectSettingByUserIdAndType(settingParam);
        if (setting != null && !setting.isEnabled()) {
            return false;
        }

        String title = (String) event.get("title");
        String detectionType = resolveDetectionType(title, event.get("isBlacklist"));
        if (detectionType != null) {
            NotificationSettingVO detectionSettingParam = new NotificationSettingVO();
            detectionSettingParam.setUserId(userId);
            detectionSettingParam.setNotificationType(detectionType);
            NotificationSettingVO detectionSetting = notificationSettingMapper.selectSettingByUserIdAndType(detectionSettingParam);
            if (detectionSetting != null && !detectionSetting.isEnabled()) {
                log.info("감지 유형별 알림 설정 OFF - userId: {}, type: {}, eventId: {}", userId, detectionType, eventId);
                return false;
            }
        }

        String message = (String) event.get("message");
        String priority = toPriority(severity);

        if (!notificationSettingService.isWebNotificationAllowed(userId, priority)) {
            log.info("야간모드/위험도별 웹 알림 설정으로 발송 생략 - userId: {}, priority: {}, eventId: {}", userId, priority, eventId);
            return false;
        }

        // 사용자별 AI 신뢰도 임계값 (알림 설정 화면 슬라이더, 기본 0.5) - 신뢰도가 기록된 이벤트만 비교
        Double confidence = toDouble(event.get("confidence"));
        if (confidence != null && confidence < notificationSettingService.getConfidenceThreshold(userId)) {
            log.info("사용자 신뢰도 임계값 미달로 발송 생략 - userId: {}, confidence: {}, eventId: {}", userId, confidence, eventId);
            return false;
        }

        NotificationVO notification = new NotificationVO();
        notification.setUserId(userId);
        notification.setEventId(eventId);
        notification.setCameraId(cameraId);
        // 카메라명·위치는 DB에 저장되지 않고 조회 시 JOIN으로 채워지지만, 신규 생성 직후 SSE로 나가는
        // 페이로드에는 JOIN이 없으므로 여기서 채워야 실시간 알림 상세 모달에 카메라/위치가 '-'로 뜨지 않는다
        if (cameraId != null) {
            Map<String, Object> camera = notificationMapper.selectCameraNameLocation(cameraId);
            if (camera != null) {
                notification.setCameraName((String) camera.get("name"));
                notification.setLocationName((String) camera.get("location"));
            }
        }
        notification.setNotificationType(NOTIFICATION_TYPE);
        notification.setTitle(title != null ? title : "이벤트 감지 (" + severity + ")");
        notification.setMessage(message != null ? message : String.format("심각도 [%s] 이벤트가 감지되었습니다.", severity));
        notification.setImageUrl((String) event.get("imageUrl"));
        notification.setPriority(priority);
        notification.setAiSummary("이벤트 심각도: " + severity);
        notification.setRead(false);
        notification.setCreatedAt(LocalDateTime.now());

        boolean saved = notificationMapper.insertNotification(notification) > 0;
        if (saved) {
            sseNotificationService.sendToUser(userId, com.study.smarteyecctvintellij.notification.vo.NotificationDto.from(notification));
        }
        return saved;
    }

    /**
     * event_log에는 세분화된 감지 타입(예: INTRUSION_DETECTED)이 별도 컬럼으로 남지 않으므로
     * EventDetectionBridgeService가 채워 넣은 한글 제목(el_event_title)으로 역매핑해
     * 감지 유형별 알림 설정(NotificationType)의 대상 타입을 판별한다.
     * 매핑되는 유형이 없으면 null을 반환하고, 이 경우 SEVERITY_ALERT 설정만으로 발송 여부가 결정된다.
     */
    private String resolveDetectionType(String title, Object isBlacklistRaw) {
        if (title == null) {
            return null;
        }
        boolean isBlacklist = "Y".equalsIgnoreCase(String.valueOf(isBlacklistRaw));
        return switch (title) {
            case "침입 감지" -> NotificationType.INTRUSION_DETECTED.name();
            case "화재 감지" -> NotificationType.FIRE_DETECTED.name();
            case "미등록 인물 감지" -> NotificationType.BLACKLIST_PERSON_ALERT.name();
            case "차량 감지", "입차 감지", "출차 감지", "불법주차 감지" ->
                    isBlacklist ? NotificationType.BLACKLIST_ALERT.name() : NotificationType.VEHICLE_DETECTED.name();
            default -> null;
        };
    }

    private String toPriority(String severity) {
        if (severity == null) {
            return "LOW";
        }
        return switch (severity) {
            case "위험", "danger" -> "CRITICAL";
            case "경고", "warning" -> "HIGH";
            case "주의", "caution" -> "MEDIUM";
            default -> "LOW";
        };
    }

    private Long toLong(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number number) {
            return number.longValue();
        }
        return Long.parseLong(value.toString().trim());
    }

    private Double toDouble(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number number) {
            return number.doubleValue();
        }
        try {
            return Double.parseDouble(value.toString().trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
