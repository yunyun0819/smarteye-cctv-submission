package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.notification.constant.NotificationType;
import com.study.smarteyecctvintellij.notification.mapper.NotificationMapper;
import com.study.smarteyecctvintellij.notification.mapper.NotificationSettingMapper;
import com.study.smarteyecctvintellij.notification.vo.NotificationSettingVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationSettingService {

    private static final String NIGHT_MODE_TYPE = "NIGHT_MODE";
    private static final int NIGHT_START_HOUR = 22;
    private static final int NIGHT_END_HOUR = 6;

    // AI 신뢰도 임계값 - 스키마 변경 없이 값(50~99)을 타입 키에 인코딩해 저장 (예: AI_CONF_THRESHOLD_80)
    public static final String CONF_THRESHOLD_PREFIX = "AI_CONF_THRESHOLD_";
    private static final int CONF_THRESHOLD_MIN_PCT = 50;   // 기존 하드코딩 필터(0.5)와 동일한 하한
    private static final int CONF_THRESHOLD_MAX_PCT = 99;
    private static final int CONF_THRESHOLD_DEFAULT_PCT = 50;

    private final NotificationSettingMapper notificationSettingMapper;
    private final NotificationMapper notificationMapper;

    // 야간 판정 기준 시계 — 배포 서버 타임존과 무관하게 한국시간 고정 (테스트에서 고정 시각 주입용 setter 제공)
    private Clock clock = Clock.system(ZoneId.of("Asia/Seoul"));

    void setClock(Clock clock) {
        this.clock = clock;
    }

    /**
     * 유저의 전체 알림 설정 조회 - DB에 저장된 값 유무와 무관하게
     * 현재 계정 role(관리자 여부)에 맞는 NotificationType 전체 목록을 내려준다.
     * (관리자만 신규 1:1 문의 알림 타입을 보게 되고, 저장된 적 없는 타입은 기본 ON으로 표시)
     * 야간 모드(NIGHT_MODE), 위험도별 채널(RISK_*_*)처럼 카탈로그에 없는 나머지 저장값도
     * 원본 타입 키 그대로 함께 내려줘서, 새로고침 후에도 프론트가 저장된 값을 복원할 수 있게 한다.
     */
    public List<NotificationSettingVO> getSettings(Long userId) {
        boolean isAdmin = Boolean.TRUE.equals(notificationMapper.selectIsAdmin(userId));

        List<NotificationSettingVO> existing = notificationSettingMapper.selectSettingsByUserId(userId);
        Map<String, NotificationSettingVO> existingByType = existing.stream()
                .collect(Collectors.toMap(NotificationSettingVO::getNotificationType, vo -> vo));

        List<NotificationSettingVO> result = new ArrayList<>();
        for (NotificationType type : NotificationType.forRole(isAdmin)) {
            NotificationSettingVO vo = existingByType.get(type.name());
            if (vo == null) {
                vo = new NotificationSettingVO();
                vo.setUserId(userId);
                vo.setNotificationType(type.name());
                vo.setEnabled(true);
            }
            vo.setLabel(type.getLabel());
            result.add(vo);
        }

        for (NotificationSettingVO vo : existing) {
            if (!existsInCatalog(vo.getNotificationType())) {
                result.add(vo);
            }
        }
        return result;
    }

    private boolean existsInCatalog(String notificationType) {
        for (NotificationType type : NotificationType.values()) {
            if (type.name().equals(notificationType)) {
                return true;
            }
        }
        return false;
    }

    // 알림 토글 (없으면 신규 등록, 있으면 반전)
    public boolean toggle(Long userId, String notificationType) {
        NotificationSettingVO param = new NotificationSettingVO();
        param.setUserId(userId);
        param.setNotificationType(notificationType);

        NotificationSettingVO existing = notificationSettingMapper.selectSettingByUserIdAndType(param);

        if (existing == null) {
            // 최초 토글 -> 비활성(false)으로 신규 등록
            param.setEnabled(false);
            return notificationSettingMapper.insertSetting(param) > 0;
        } else {
            return notificationSettingMapper.updateToggle(param) > 0;
        }
    }

    // 알림 설정을 명시된 값으로 설정 (없으면 신규 등록, 있으면 갱신)
    public boolean setEnabled(Long userId, String notificationType, boolean enabled) {
        // AI 신뢰도 임계값은 값이 타입 키에 인코딩된 특수 설정이라 토글이 아닌 행 교체로 처리
        if (notificationType != null && notificationType.startsWith(CONF_THRESHOLD_PREFIX)) {
            return saveConfidenceThreshold(userId, parseThresholdPct(notificationType));
        }

        NotificationSettingVO param = new NotificationSettingVO();
        param.setUserId(userId);
        param.setNotificationType(notificationType);

        NotificationSettingVO existing = notificationSettingMapper.selectSettingByUserIdAndType(param);
        param.setEnabled(enabled);

        if (existing == null) {
            return notificationSettingMapper.insertSetting(param) > 0;
        } else {
            return notificationSettingMapper.updateEnabled(param) > 0;
        }
    }

    /**
     * AI 신뢰도 임계값 저장 - 값이 타입 키에 인코딩되므로 기존 행을 지우고 새 행 하나만 유지한다.
     */
    @Transactional
    public boolean saveConfidenceThreshold(Long userId, int thresholdPct) {
        int pct = clampThresholdPct(thresholdPct);
        notificationSettingMapper.deleteByTypePrefix(userId, CONF_THRESHOLD_PREFIX);

        NotificationSettingVO vo = new NotificationSettingVO();
        vo.setUserId(userId);
        vo.setNotificationType(CONF_THRESHOLD_PREFIX + pct);
        vo.setEnabled(true);
        boolean saved = notificationSettingMapper.insertSetting(vo) > 0;
        log.info("AI 신뢰도 임계값 저장 - userId: {}, threshold: {}%", userId, pct);
        return saved;
    }

    /**
     * 알림 발송 최소 신뢰도 조회 (0.0~1.0) - 저장된 값이 없으면 기존 하드코딩 필터와 동일한 0.5.
     * NotificationService(낙상·발작 등)와 EventSeverityNotificationService가 발송 직전에 참조한다.
     */
    public double getConfidenceThreshold(Long userId) {
        String type = notificationSettingMapper.selectTypeByPrefix(userId, CONF_THRESHOLD_PREFIX);
        if (type == null) {
            return CONF_THRESHOLD_DEFAULT_PCT / 100.0;
        }
        return clampThresholdPct(parseThresholdPct(type)) / 100.0;
    }

    private int parseThresholdPct(String notificationType) {
        try {
            return Integer.parseInt(notificationType.substring(CONF_THRESHOLD_PREFIX.length()));
        } catch (NumberFormatException e) {
            return CONF_THRESHOLD_DEFAULT_PCT;
        }
    }

    private int clampThresholdPct(int pct) {
        return Math.max(CONF_THRESHOLD_MIN_PCT, Math.min(CONF_THRESHOLD_MAX_PCT, pct));
    }

    /**
     * 웹(SSE) 알림을 실제로 보내도 되는지 판단 — 알림 설정 화면의 "야간 모드"와 "위험도별 알림 수단(웹)"을 반영한다.
     * - 야간 모드가 켜져 있고 현재 시각(한국시간)이 22시~06시 사이면 웹 채널을 막되,
     *   위험(RED/CRITICAL) 알림은 낙상·발작 등 생명과 직결되므로 야간에도 차단하지 않는다
     *   (AiFilterService의 "응급 알림은 억제하지 않는다" 원칙과 동일).
     * - 그 외에는 priority에 대응하는 RISK_{레벨}_WEB 설정을 확인한다. 저장된 값이 없으면
     *   프론트의 기본값(RED/ORANGE/YELLOW=on, GREEN=off)과 동일하게 취급한다.
     * 이메일/SMS/모바일 Push는 발송 연동이 아직 없어 이 판단 대상에서 제외한다.
     */
    public boolean isWebNotificationAllowed(Long userId, String priority) {
        String riskId = riskIdFromPriority(priority);
        if (!"RED".equals(riskId) && isNightModeActive(userId)) {
            return false;
        }
        boolean defaultOn = !"GREEN".equals(riskId);
        return isEnabled(userId, "RISK_" + riskId + "_WEB", defaultOn);
    }

    private boolean isNightModeActive(Long userId) {
        if (!isEnabled(userId, NIGHT_MODE_TYPE, false)) {
            return false;
        }
        // 서버가 UTC 등 다른 타임존으로 배포돼도 야간 판정은 한국시간 기준으로 고정
        int hour = LocalTime.now(clock).getHour();
        return hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR;
    }

    private String riskIdFromPriority(String priority) {
        if (priority == null) {
            return "YELLOW";
        }
        return switch (priority) {
            case "CRITICAL" -> "RED";
            case "HIGH" -> "ORANGE";
            case "MEDIUM" -> "YELLOW";
            case "LOW" -> "GREEN";
            default -> "YELLOW";
        };
    }

    private boolean isEnabled(Long userId, String notificationType, boolean defaultValue) {
        NotificationSettingVO param = new NotificationSettingVO();
        param.setUserId(userId);
        param.setNotificationType(notificationType);
        NotificationSettingVO existing = notificationSettingMapper.selectSettingByUserIdAndType(param);
        return existing != null ? existing.isEnabled() : defaultValue;
    }
}
