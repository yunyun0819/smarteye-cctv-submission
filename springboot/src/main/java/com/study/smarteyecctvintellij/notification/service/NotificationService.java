package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.notification.constant.NotificationType;
import com.study.smarteyecctvintellij.notification.mapper.NotificationMapper;
import com.study.smarteyecctvintellij.notification.mapper.NotificationSettingMapper;
import com.study.smarteyecctvintellij.notification.vo.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static java.time.LocalDateTime.now;

@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationMapper notificationMapper;
    private final NotificationSettingMapper notificationSettingMapper;
    private final NotificationSettingService notificationSettingService;
    private final AiFilterService aiFilterService;
    private final SseNotificationService sseNotificationService;
    private final EmergencyTrackingService emergencyTrackingService;

    // 동일 카메라·동일 알림유형 재감지를 중복으로 간주할 시간 윈도우 (초 단위)
    @Value("${notification.dedup.window-seconds:30}")
    private int dedupWindowSeconds;

    // 지도 "이벤트 위치 표시" 마커가 대상으로 삼는 최대 경과 시간 (시간 단위)
    // 이 값이 없으면 알림이 뜸한 계정에서 며칠 지난 이벤트도 계속 지도 위에 "최근 이벤트"로 표시됨
    @Value("${notification.map-event.max-age-hours:24}")
    private int mapEventMaxAgeHours;

    /**
     * 최근 dedupWindowSeconds 이내에 같은 카메라·같은 유형 알림이 이미 있으면
     * 새 알림을 만드는 대신 기존 알림들의 발생 횟수(duplicateCount)만 +1 하고 SSE로 갱신 전송한다.
     * - AI/CCTV 쪽이 동일 감지를 짧은 간격으로 반복 콜백할 때 알림이 매번 새로 쌓이는 것을 방지하면서도
     *   "같은 알림이 N회 반복 발생"이라는 정보는 유지한다.
     * - 중복으로 처리돼도 응급 사건 동선 추적은 끊기면 안 되므로 위치 이력은 계속 누적한다.
     *
     * @return true면 중복으로 처리 완료된 것이므로 호출 측은 새 알림 생성을 건너뛰어야 함
     */
    private boolean handleIfDuplicate(FallEventCallbackVO event, String notificationType) {
        Long cameraId = event.getCameraId();
        if (cameraId == null) {
            return false;
        }
        LocalDateTime since = now().minusSeconds(dedupWindowSeconds);
        List<NotificationVO> recent = notificationMapper.selectRecentByTypeAndCamera(cameraId, notificationType, since);
        if (recent.isEmpty()) {
            return false;
        }

        for (NotificationVO notification : recent) {
            notificationMapper.incrementDuplicateCount(notification.getNotificationId());
            notification.setDuplicateCount(notification.getDuplicateCount() + 1);
            sseNotificationService.sendToUser(notification.getUserId(), NotificationDto.from(notification));
            // 응급 사건 위치 이력 누적 (진행 중 사건이 있으면 이어붙이고, 없으면 기존 알림에 연결해 신규 생성)
            emergencyTrackingService.recordEvent(notification.getUserId(), notification.getNotificationId(), event);
        }
        log.info("중복 알림 카운트 증가 - cameraId: {}, type: {}, window: {}초, 대상 {}건",
                cameraId, notificationType, dedupWindowSeconds, recent.size());
        return true;
    }

    /**
     * AI(/event/classify)로 알림 우선순위·분류 사유를 조회
     * - frequency1h: 최근 1시간 동일 카메라·동일 유형 발생 횟수 (반복 감지를 AI가 우선순위에 반영)
     * - AI 서버 미응답 시에도 HIGH로 안전하게 폴백되므로(AiFilterService 참고) 알림 발송 자체는 항상 진행됨
     */
    private AiFilterResponseVO resolvePriority(Long cameraId, String notificationType) {
        LocalDateTime since = now().minusHours(1);
        int frequency1h = cameraId != null
                ? notificationMapper.countNotificationsInLastHour(cameraId, notificationType, since)
                : 0;

        AiFilterRequestVO request = new AiFilterRequestVO();
        request.setEventType(notificationType);
        request.setHour(now().getHour());
        request.setFrequency1h(frequency1h);
        return aiFilterService.predict(request);
    }

    /**
     * 알림 상세 모달용 카메라명·위치 조회 (camera 테이블)
     * - 대상 사용자 수만큼 반복 조회하지 않도록 이벤트당 한 번만 호출해서 재사용할 것
     */
    private CameraInfo lookupCameraInfo(Long cameraId) {
        if (cameraId == null) {
            return new CameraInfo(null, null);
        }
        Map<String, Object> camera = notificationMapper.selectCameraNameLocation(cameraId);
        if (camera == null) {
            return new CameraInfo(null, null);
        }
        return new CameraInfo((String) camera.get("name"), (String) camera.get("location"));
    }

    private record CameraInfo(String name, String location) {
    }

    // 관리자 알림 피드 한 번에 가져올 최대 건수 (드롭다운/전체목록 모두 이 안에서 자체 페이징)
    private static final int ADMIN_FEED_MAX = 300;

    // 관리자 본인 앞 실제 알림 중 피드에 병합할 타입 (NotificationType.adminOnly=true, 예: 신규 1:1 문의) -
    // 이 필터가 없으면 그 계정이 카메라 소유자로도 등록돼 있을 경우 낙상/침입 등 일반 감지 알림까지
    // 관리자 피드에 섞여 보인다 (관리자 피드는 계정 관리 이벤트 + 문의만 노출하도록 의도됨)
    private static final Set<String> ADMIN_ONLY_NOTIFICATION_TYPES = Arrays.stream(NotificationType.values())
            .filter(NotificationType::isAdminOnly)
            .map(Enum::name)
            .collect(Collectors.toSet());

    // 알림 목록 조회 (DTO 변환) - 관리자는 일반 CCTV 알림 대신 계정 관리 알림 피드를 받음
    public List<NotificationDto> getNotifications(Long userId) {
        if (isAdmin(userId)) {
            return getAdminNotifications(userId);
        }
        return notificationMapper.selectNotificationsByUserId(userId)
                .stream()
                .map(NotificationDto::from)
                .collect(Collectors.toList());
    }

    // 알림 목록 페이지 조회 - 알림 드롭다운(limit=10)과 전체 목록 페이지(limit=20)에서 공용으로 사용
    public List<NotificationDto> getNotifications(Long userId, int limit, int offset) {
        if (isAdmin(userId)) {
            return paginate(getAdminNotifications(userId), limit, offset);
        }
        return notificationMapper.selectNotificationsByUserIdPaged(userId, limit, offset)
                .stream()
                .map(NotificationDto::from)
                .collect(Collectors.toList());
    }

    /**
     * 전체 목록 페이지 전용 - 검색어·기간·카테고리 필터를 DB 레벨에서 적용해 조회
     * (필터가 현재 페이지 20건 안에서만 동작하던 것을 전체 이력 대상으로 확장 -
     *  카테고리 탭도 서버에서 걸러야 다른 페이지에 있는 항목이 "알림 없음"으로 잘못 보이지 않음)
     * 관리자는 계정 관리 알림 피드에 동일한 검색어·기간·카테고리 필터를 자바 레벨에서 적용해 사용
     */
    public List<NotificationDto> getNotifications(Long userId, int limit, int offset,
                                                    String search, LocalDateTime dateFrom, LocalDateTime dateTo,
                                                    String category) {
        if (isAdmin(userId)) {
            return paginate(filterAdminNotifications(userId, search, dateFrom, dateTo, category), limit, offset);
        }
        return notificationMapper.selectNotificationsByUserIdPagedFiltered(userId, limit, offset, search, dateFrom, dateTo, category)
                .stream()
                .map(NotificationDto::from)
                .collect(Collectors.toList());
    }

    // 유저의 전체 알림 개수 (전체 목록 페이지 페이지네이션용)
    public int getTotalNotificationCount(Long userId) {
        if (isAdmin(userId)) {
            return getAdminNotifications(userId).size();
        }
        return notificationMapper.countAllByUserId(userId);
    }

    // 위 검색어·기간·카테고리 필터가 적용된 전체 개수 (전체 목록 페이지 페이지네이션용)
    public int getTotalNotificationCount(Long userId, String search, LocalDateTime dateFrom, LocalDateTime dateTo, String category) {
        if (isAdmin(userId)) {
            return filterAdminNotifications(userId, search, dateFrom, dateTo, category).size();
        }
        return notificationMapper.countAllByUserIdFiltered(userId, search, dateFrom, dateTo, category);
    }

    // 안읽은 알림 개수 - 관리자는 본인 앞으로 저장된 알림 중 관리자 전용 타입(신규 1:1 문의 등)만 세어준다
    // (합성 피드 항목은 DB에 없으므로 집계에 포함 안 됨, 일반 감지 알림은 getAdminNotifications와
    // 동일하게 배지에서도 제외해야 관리자 피드 내용과 배지 수가 어긋나지 않는다)
    public int getUnreadCount(Long userId) {
        if (isAdmin(userId)) {
            return notificationMapper.countUnreadByTypes(userId, List.copyOf(ADMIN_ONLY_NOTIFICATION_TYPES));
        }
        return notificationMapper.countUnread(userId);
    }

    // 단건 읽음 처리 (본인 소유만) - 관리자 알림 피드 항목(음수 id)은 실제 저장된 알림이 아니므로 무시하고 성공 처리
    public boolean markRead(Long userId, Long notificationId) {
        if (notificationId < 0) {
            return true;
        }
        return notificationMapper.updateRead(notificationId, userId) > 0;
    }

    // 전체 읽음 처리 - 관리자는 합성 피드 항목(DB에 없음)이 섞여 있어 갱신 0건이어도 성공으로 처리
    public boolean markAllRead(Long userId) {
        if (isAdmin(userId)) {
            notificationMapper.updateAllRead(userId);
            return true;
        }
        return notificationMapper.updateAllRead(userId) > 0;
    }

    // 알림 삭제 (본인 소유만) - 관리자 알림 피드 항목(음수 id)은 실제 저장된 알림이 아니므로 무시하고 성공 처리
    public boolean deleteNotification(Long userId, Long notificationId) {
        if (notificationId < 0) {
            return true;
        }
        return notificationMapper.deleteNotification(notificationId, userId) > 0;
    }

    private boolean isAdmin(Long userId) {
        return Boolean.TRUE.equals(notificationMapper.selectIsAdmin(userId));
    }

    private List<NotificationDto> paginate(List<NotificationDto> list, int limit, int offset) {
        if (offset >= list.size()) return List.of();
        int end = Math.min(offset + limit, list.size());
        return list.subList(offset, end);
    }

    private List<NotificationDto> filterAdminNotifications(Long userId, String search, LocalDateTime dateFrom, LocalDateTime dateTo, String category) {
        // 관리자 알림 피드(계정 관리 이벤트 + 본인 앞 알림)는 관리자 전체 목록 페이지에 카테고리 탭이 없어
        // 'system'으로 통합 취급 - 다른 카테고리를 지정하면(직접 API 호출) 결과 없음
        if (category != null && !category.equals("all") && !category.equals("system")) {
            return List.of();
        }
        return getAdminNotifications(userId).stream()
                .filter(n -> search == null || search.isBlank()
                        || (n.getTitle() != null && n.getTitle().contains(search))
                        || (n.getMessage() != null && n.getMessage().contains(search)))
                .filter(n -> {
                    if (n.getCreatedAt() == null || (dateFrom == null && dateTo == null)) return true;
                    LocalDateTime ts = LocalDateTime.parse(n.getCreatedAt());
                    if (dateFrom != null && ts.isBefore(dateFrom)) return false;
                    if (dateTo != null && ts.isAfter(dateTo)) return false;
                    return true;
                })
                .collect(Collectors.toList());
    }

    /**
     * 관리자 알림 피드 - 신규 회원가입/회원 탈퇴/계정 잠금/관리자 권한 변경을
     * users·audit_log 테이블에서 직접 조회해 합성한다 (별도 트리거·저장 없이 기존 계정 데이터만 읽음).
     * 실제 저장된 알림이 아니므로 id는 음수로 합성해 실제 알림 id와 충돌하지 않게 한다.
     * 관리자 본인 앞으로 DB에 저장된 실제 알림(신규 1:1 문의 등)도 함께 병합한다 —
     * 병합하지 않으면 SSE로 실시간 수신한 알림이 새로고침 후 목록에서 사라진다(저장은 되어 있는데 조회 경로가 없음).
     */
    private List<NotificationDto> getAdminNotifications(Long userId) {
        List<NotificationDto> merged = new java.util.ArrayList<>();

        // 본인 앞 실제 알림 (양수 id - 읽음/삭제 API가 일반 알림과 동일하게 동작)
        // 관리자 전용 타입(신규 1:1 문의 등)만 병합 - 그 외 타입은 이 계정이 카메라 소유자여도
        // (예: 감지 알림 테스트로 우연히 쌓인 경우) 관리자 피드에 노출하지 않는다
        notificationMapper.selectNotificationsByUserIdPaged(userId, ADMIN_FEED_MAX, 0)
                .stream()
                .filter(vo -> ADMIN_ONLY_NOTIFICATION_TYPES.contains(vo.getNotificationType()))
                .map(NotificationDto::from)
                .forEach(merged::add);

        for (Map<String, Object> row : notificationMapper.selectAdminSignupEvents(ADMIN_FEED_MAX)) {
            merged.add(adminEventToDto(1, row, "신규 회원 가입",
                    String.format("%s(%s)님이 신규 가입했습니다.", row.get("name"), row.get("email"))));
        }
        for (Map<String, Object> row : notificationMapper.selectAdminWithdrawalEvents(ADMIN_FEED_MAX)) {
            merged.add(adminEventToDto(2, row, "회원 탈퇴",
                    String.format("%s(%s)님이 탈퇴했습니다.", row.get("name"), row.get("email"))));
        }
        for (Map<String, Object> row : notificationMapper.selectAdminLockEvents(ADMIN_FEED_MAX)) {
            merged.add(adminEventToDto(3, row, "계정 잠금",
                    String.format("%s(%s) 계정이 잠금 처리되었습니다.", row.get("name"), row.get("email"))));
        }
        for (Map<String, Object> row : notificationMapper.selectAdminRoleChangeEvents(ADMIN_FEED_MAX)) {
            merged.add(adminEventToDto(4, row, "관리자 권한 변경",
                    String.format("%s(%s)님의 %s", row.get("name"), row.get("email"), row.get("context"))));
        }

        merged.sort((a, b) -> {
            if (a.getCreatedAt() == null) return 1;
            if (b.getCreatedAt() == null) return -1;
            return b.getCreatedAt().compareTo(a.getCreatedAt());
        });

        return merged.size() > ADMIN_FEED_MAX ? merged.subList(0, ADMIN_FEED_MAX) : merged;
    }

    private NotificationDto adminEventToDto(int category, Map<String, Object> row, String title, String message) {
        Object rawId = row.get("id");
        long id = rawId instanceof Number n ? n.longValue() : 0L;
        Object ts = row.get("ts");
        return NotificationDto.builder()
                .id(-(category * 10_000_000L + id))
                .type("system")
                .title(title)
                .message(message)
                .isRead(true)
                .duplicateCount(1)
                .createdAt(ts != null ? ts.toString().replace(' ', 'T') : null)
                .build();
    }

    // 지도 "이벤트 위치 표시" 전용 - 안읽음 우선이 아닌 순수 최신순 목록 (DTO 변환)
    // mapEventMaxAgeHours 이내에 발생한 것만 대상으로 해서, 오래된 이벤트가 계속 지도 마커로 남지 않도록 함
    public List<NotificationDto> getRecentWithCamera(Long userId, int limit) {
        LocalDateTime since = now().minusHours(mapEventMaxAgeHours);
        return notificationMapper.selectRecentWithCameraByUserId(userId, limit, since)
                .stream()
                .map(NotificationDto::from)
                .collect(Collectors.toList());
    }

    /**
     * 낙상 감지 이벤트 처리
     * - 해당 카메라 소유자에게만 알림 저장 + SSE 전송 (FALL_DETECTED 설정 OFF면 생략)
     * - YOLOv8-Pose 신뢰도(confidence)가 0.5 이상일 때만 전송
     */
    public int processFallEvent(FallEventCallbackVO event) {
        if (event.getConfidence() < 0.5) {
            log.info("낙상 신뢰도 낮음 ({}), 알림 생략", event.getConfidence());
            return 0;
        }
        if (handleIfDuplicate(event, "FALL_DETECTED")) {
            return 0;
        }

        List<Long> targetUserIds = notificationSettingMapper.selectEnabledCameraOwnerIds(event.getCameraId(), "FALL_DETECTED");
        if (targetUserIds.isEmpty()) {
            log.info("FALL_DETECTED 알림 대상 없음 (카메라 소유자 미확인 또는 설정 OFF) - cameraId: {}", event.getCameraId());
            return 0;
        }

        AiFilterResponseVO ai = resolvePriority(event.getCameraId(), "FALL_DETECTED");
        CameraInfo camera = lookupCameraInfo(event.getCameraId());

        int notified = 0;
        for (Long userId : targetUserIds) {
            if (!notificationSettingService.isWebNotificationAllowed(userId, ai.getLevel())) {
                continue;
            }
            // 사용자별 AI 신뢰도 임계값 (알림 설정 화면 슬라이더, 기본 0.5) 미만이면 발송 생략
            if (event.getConfidence() < notificationSettingService.getConfidenceThreshold(userId)) {
                log.info("사용자 신뢰도 임계값 미달로 발송 생략 - userId: {}, confidence: {}", userId, event.getConfidence());
                continue;
            }
            NotificationVO notification = new NotificationVO();
            notification.setUserId(userId);
            notification.setNotificationType("FALL_DETECTED");
            notification.setCameraId(event.getCameraId());
            notification.setCameraName(camera.name());
            notification.setLocationName(camera.location());
            notification.setTitle("🚨 낙상 감지 - 즉시 확인 필요");
            notification.setMessage(String.format("🚨 낙상 감지 (신뢰도: %.0f%%) - 즉시 확인 필요", event.getConfidence() * 100));
            notification.setPriority(ai.getLevel());
            notification.setAiSummary(ai.getMessage());
            notification.setConfidence(event.getConfidence());
            notification.setRead(false);
            notification.setCreatedAt(now());

            boolean saved = notificationMapper.insertNotification(notification) > 0;
            if (saved) {
                sseNotificationService.sendToUser(userId, NotificationDto.from(notification));
                emergencyTrackingService.recordEvent(userId, notification.getNotificationId(), event);
                notified++;
            }
        }

        log.info("낙상 알림 전송 완료 - cameraId: {}, 대상 {}명", event.getCameraId(), notified);
        return notified;
    }

    /**
     * 발작 감지 이벤트 처리
     * - 해당 카메라 소유자에게만 알림 저장 + SSE 전송 (SEIZURE_DETECTED 설정 OFF면 생략)
     * - 신뢰도 0.5 이상일 때만 전송
     */
    public int processSeizureEvent(FallEventCallbackVO event) {
        if (event.getConfidence() < 0.5) {
            log.info("발작 신뢰도 낮음 ({}), 알림 생략", event.getConfidence());
            return 0;
        }
        if (handleIfDuplicate(event, "SEIZURE_DETECTED")) {
            return 0;
        }

        List<Long> targetUserIds = notificationSettingMapper.selectEnabledCameraOwnerIds(event.getCameraId(), "SEIZURE_DETECTED");
        if (targetUserIds.isEmpty()) {
            log.info("SEIZURE_DETECTED 알림 대상 없음 (카메라 소유자 미확인 또는 설정 OFF) - cameraId: {}", event.getCameraId());
            return 0;
        }

        AiFilterResponseVO ai = resolvePriority(event.getCameraId(), "SEIZURE_DETECTED");
        CameraInfo camera = lookupCameraInfo(event.getCameraId());

        int notified = 0;
        for (Long userId : targetUserIds) {
            if (!notificationSettingService.isWebNotificationAllowed(userId, ai.getLevel())) {
                continue;
            }
            // 사용자별 AI 신뢰도 임계값 (알림 설정 화면 슬라이더, 기본 0.5) 미만이면 발송 생략
            if (event.getConfidence() < notificationSettingService.getConfidenceThreshold(userId)) {
                log.info("사용자 신뢰도 임계값 미달로 발송 생략 - userId: {}, confidence: {}", userId, event.getConfidence());
                continue;
            }
            NotificationVO notification = new NotificationVO();
            notification.setUserId(userId);
            notification.setNotificationType("SEIZURE_DETECTED");
            notification.setCameraId(event.getCameraId());
            notification.setCameraName(camera.name());
            notification.setLocationName(camera.location());
            notification.setTitle("🆘 발작(경련) 감지 - 즉시 응급 조치 필요");
            notification.setMessage(String.format("🆘 발작(경련) 감지 (신뢰도: %.0f%%) - 즉시 응급 조치 필요", event.getConfidence() * 100));
            notification.setPriority(ai.getLevel());
            notification.setAiSummary(ai.getMessage());
            notification.setConfidence(event.getConfidence());
            notification.setRead(false);
            notification.setCreatedAt(now());

            boolean saved = notificationMapper.insertNotification(notification) > 0;
            if (saved) {
                sseNotificationService.sendToUser(userId, NotificationDto.from(notification));
                emergencyTrackingService.recordEvent(userId, notification.getNotificationId(), event);
                notified++;
            }
        }

        log.info("발작 알림 전송 완료 - cameraId: {}, 대상 {}명", event.getCameraId(), notified);
        return notified;
    }

    /**
     * 장시간 낙상 이벤트 처리
     * - 낙상 상태가 60초 이상 지속될 때 발생, 해당 카메라 소유자에게만 발송
     */
    public int processProlongedFallEvent(FallEventCallbackVO event) {
        if (handleIfDuplicate(event, "PROLONGED_FALL")) {
            return 0;
        }

        List<Long> targetUserIds = notificationSettingMapper.selectEnabledCameraOwnerIds(event.getCameraId(), "PROLONGED_FALL");
        if (targetUserIds.isEmpty()) {
            log.info("PROLONGED_FALL 알림 대상 없음 (카메라 소유자 미확인 또는 설정 OFF) - cameraId: {}", event.getCameraId());
            return 0;
        }

        AiFilterResponseVO ai = resolvePriority(event.getCameraId(), "PROLONGED_FALL");
        CameraInfo camera = lookupCameraInfo(event.getCameraId());

        int notified = 0;
        for (Long userId : targetUserIds) {
            if (!notificationSettingService.isWebNotificationAllowed(userId, ai.getLevel())) {
                continue;
            }
            // 사용자별 AI 신뢰도 임계값 (알림 설정 화면 슬라이더, 기본 0.5) 미만이면 발송 생략
            if (event.getConfidence() < notificationSettingService.getConfidenceThreshold(userId)) {
                log.info("사용자 신뢰도 임계값 미달로 발송 생략 - userId: {}, confidence: {}", userId, event.getConfidence());
                continue;
            }
            NotificationVO notification = new NotificationVO();
            notification.setUserId(userId);
            notification.setNotificationType("PROLONGED_FALL");
            notification.setCameraId(event.getCameraId());
            notification.setCameraName(camera.name());
            notification.setLocationName(camera.location());
            notification.setTitle("🚨 장시간 낙상 감지 - 즉시 확인 필요");
            notification.setMessage("🚨 장시간 낙상 감지 (1분 이상) - 즉시 확인 필요");
            notification.setPriority(ai.getLevel());
            notification.setAiSummary(ai.getMessage());
            notification.setConfidence(event.getConfidence());
            notification.setRead(false);
            notification.setCreatedAt(now());

            boolean saved = notificationMapper.insertNotification(notification) > 0;
            if (saved) {
                sseNotificationService.sendToUser(userId, NotificationDto.from(notification));
                emergencyTrackingService.recordEvent(userId, notification.getNotificationId(), event);
                notified++;
            }
        }

        log.info("장시간 낙상 알림 전송 완료 - cameraId: {}, 대상 {}명", event.getCameraId(), notified);
        return notified;
    }

    /**
     * 의식불명 의심 이벤트 처리
     * - 낙상 중 사지 무동작(표준편차 낮음) 상태가 감지될 때 발생, 해당 카메라 소유자에게만 발송
     */
    public int processUnconsciousEvent(FallEventCallbackVO event) {
        if (event.getConfidence() < 0.5) {
            log.info("의식불명 신뢰도 낮음 ({}), 알림 생략", event.getConfidence());
            return 0;
        }
        if (handleIfDuplicate(event, "UNCONSCIOUS_SUSPECTED")) {
            return 0;
        }

        List<Long> targetUserIds = notificationSettingMapper.selectEnabledCameraOwnerIds(event.getCameraId(), "UNCONSCIOUS_SUSPECTED");
        if (targetUserIds.isEmpty()) {
            log.info("UNCONSCIOUS_SUSPECTED 알림 대상 없음 (카메라 소유자 미확인 또는 설정 OFF) - cameraId: {}", event.getCameraId());
            return 0;
        }

        AiFilterResponseVO ai = resolvePriority(event.getCameraId(), "UNCONSCIOUS_SUSPECTED");
        CameraInfo camera = lookupCameraInfo(event.getCameraId());

        int notified = 0;
        for (Long userId : targetUserIds) {
            if (!notificationSettingService.isWebNotificationAllowed(userId, ai.getLevel())) {
                continue;
            }
            // 사용자별 AI 신뢰도 임계값 (알림 설정 화면 슬라이더, 기본 0.5) 미만이면 발송 생략
            if (event.getConfidence() < notificationSettingService.getConfidenceThreshold(userId)) {
                log.info("사용자 신뢰도 임계값 미달로 발송 생략 - userId: {}, confidence: {}", userId, event.getConfidence());
                continue;
            }
            NotificationVO notification = new NotificationVO();
            notification.setUserId(userId);
            notification.setNotificationType("UNCONSCIOUS_SUSPECTED");
            notification.setCameraId(event.getCameraId());
            notification.setCameraName(camera.name());
            notification.setLocationName(camera.location());
            notification.setTitle("🆘 의식불명 의심 - 즉시 응급 조치 필요");
            notification.setMessage(String.format("🆘 의식불명 의심 (신뢰도: %.0f%%) - 무동작 지속, 즉시 응급 조치 필요", event.getConfidence() * 100));
            notification.setPriority(ai.getLevel());
            notification.setAiSummary(ai.getMessage());
            notification.setConfidence(event.getConfidence());
            notification.setRead(false);
            notification.setCreatedAt(now());

            boolean saved = notificationMapper.insertNotification(notification) > 0;
            if (saved) {
                sseNotificationService.sendToUser(userId, NotificationDto.from(notification));
                emergencyTrackingService.recordEvent(userId, notification.getNotificationId(), event);
                notified++;
            }
        }

        log.info("의식불명 의심 알림 전송 완료 - cameraId: {}, 대상 {}명", event.getCameraId(), notified);
        return notified;
    }

    /**
     * Python 콜백 라우팅 - eventType에 따라 적절한 처리 메서드로 분기
     */
    public int processDetectionEvent(FallEventCallbackVO event) {
        return switch (event.getEventType()) {
            case "SEIZURE_DETECTED"      -> processSeizureEvent(event);
            case "PROLONGED_FALL"        -> processProlongedFallEvent(event);
            case "UNCONSCIOUS_SUSPECTED" -> processUnconsciousEvent(event);
            default                      -> processFallEvent(event);
        };
    }

    /**
     * 테스트 알림 발송 - 알림 설정 화면에서 선택한 감지 유형에 대해 실제 알림을 생성하고 SSE로 즉시 전송
     * 수동 테스트 목적이므로 알림 설정 ON/OFF, AI 필터와 무관하게 항상 전송됨
     * 상세 모달 확인용으로 카메라명·위치·신뢰도에 샘플 값을 채워서 보냄 (실제 감지가 아니므로 aiSummary로 명시)
     */
    public int sendTestNotifications(Long userId, List<TestNotificationRequestVO.Item> items, List<String> channels) {
        if (items == null) return 0;

        String channelSuffix = (channels != null && !channels.isEmpty())
                ? " (선택 채널: " + String.join(", ", channels) + ")"
                : "";

        Long sampleCameraId = notificationMapper.selectFirstCameraId(String.valueOf(userId));
        CameraInfo camera = sampleCameraId != null
                ? lookupCameraInfo(sampleCameraId)
                : new CameraInfo("TEST-CAM-01", "테스트 구역");

        int sent = 0;
        for (TestNotificationRequestVO.Item item : items) {
            NotificationVO notification = new NotificationVO();
            notification.setUserId(userId);
            notification.setNotificationType(item.getType());
            notification.setCameraId(sampleCameraId);
            notification.setCameraName(camera.name());
            notification.setLocationName(camera.location());
            notification.setTitle("[테스트] " + item.getLabel());
            notification.setMessage(String.format("[테스트 알림] %s 알림 발송 테스트입니다.%s", item.getLabel(), channelSuffix));
            notification.setPriority("LOW");
            notification.setConfidence(0.95);
            notification.setAiSummary("테스트 알림입니다 - 실제 감지 아님");
            notification.setRead(false);
            notification.setCreatedAt(now());

            boolean saved = notificationMapper.insertNotification(notification) > 0;
            if (saved) {
                sseNotificationService.sendToUser(userId, NotificationDto.from(notification));
                sent++;
            }
        }

        log.info("테스트 알림 전송 완료 - userId: {}, 대상 {}건", userId, sent);
        return sent;
    }
}
