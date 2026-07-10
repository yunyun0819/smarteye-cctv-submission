package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.notification.mapper.NotificationMapper;
import com.study.smarteyecctvintellij.notification.mapper.NotificationSettingMapper;
import com.study.smarteyecctvintellij.notification.vo.NotificationSettingVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * 위험도별 웹 알림 채널(RISK_*_*)과 야간 모드(NIGHT_MODE) 설정이
 * isWebNotificationAllowed()에 반영되는지 검증
 */
class NotificationSettingServiceTest {

    @Mock
    private NotificationSettingMapper notificationSettingMapper;
    @Mock
    private NotificationMapper notificationMapper;

    private NotificationSettingService service;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
        service = new NotificationSettingService(notificationSettingMapper, notificationMapper);
    }

    private void stubSetting(String type, Boolean enabledOrNull) {
        NotificationSettingVO result = null;
        if (enabledOrNull != null) {
            result = new NotificationSettingVO();
            result.setEnabled(enabledOrNull);
        }
        when(notificationSettingMapper.selectSettingByUserIdAndType(argThat(
                vo -> vo != null && type.equals(vo.getNotificationType()))))
                .thenReturn(result);
    }

    @Test
    void 저장된_설정이_없으면_RED_ORANGE_YELLOW는_기본적으로_허용된다() {
        stubSetting("NIGHT_MODE", null);
        stubSetting("RISK_RED_WEB", null);
        stubSetting("RISK_ORANGE_WEB", null);
        stubSetting("RISK_YELLOW_WEB", null);

        assertTrue(service.isWebNotificationAllowed(1L, "CRITICAL"));
        assertTrue(service.isWebNotificationAllowed(1L, "HIGH"));
        assertTrue(service.isWebNotificationAllowed(1L, "MEDIUM"));
    }

    @Test
    void 저장된_설정이_없으면_GREEN_LOW는_기본적으로_차단된다() {
        stubSetting("NIGHT_MODE", null);
        stubSetting("RISK_GREEN_WEB", null);

        assertFalse(service.isWebNotificationAllowed(1L, "LOW"));
    }

    @Test
    void 위험도별_웹채널을_명시적으로_꺼두면_차단된다() {
        stubSetting("NIGHT_MODE", null);
        stubSetting("RISK_ORANGE_WEB", false);

        assertFalse(service.isWebNotificationAllowed(1L, "HIGH"));
    }

    @Test
    void 위험도별_웹채널을_명시적으로_켜두면_GREEN도_허용된다() {
        stubSetting("NIGHT_MODE", null);
        stubSetting("RISK_GREEN_WEB", true);

        assertTrue(service.isWebNotificationAllowed(1L, "LOW"));
    }

    @Test
    void 야간모드가_꺼져있으면_위험도별_채널_설정만으로_판단한다() {
        stubSetting("NIGHT_MODE", false);
        stubSetting("RISK_RED_WEB", null);

        assertTrue(service.isWebNotificationAllowed(1L, "CRITICAL"));
    }

    // 한국시간 기준 특정 시각으로 야간 판정 시계를 고정 (23시 = 야간, 14시 = 주간)
    private void fixKstHour(int hour) {
        ZoneId kst = ZoneId.of("Asia/Seoul");
        Instant instant = Instant.parse("2026-07-08T00:00:00Z")
                .atZone(kst).withHour(hour).withMinute(0).toInstant();
        service.setClock(Clock.fixed(instant, kst));
    }

    @Test
    void 야간모드_야간시간에는_HIGH_이하_웹알림이_차단된다() {
        stubSetting("NIGHT_MODE", true);
        stubSetting("RISK_ORANGE_WEB", true);
        stubSetting("RISK_YELLOW_WEB", true);
        fixKstHour(23);

        assertFalse(service.isWebNotificationAllowed(1L, "HIGH"));
        assertFalse(service.isWebNotificationAllowed(1L, "MEDIUM"));
    }

    @Test
    void 야간모드여도_CRITICAL_응급알림은_차단되지_않는다() {
        stubSetting("NIGHT_MODE", true);
        stubSetting("RISK_RED_WEB", null);
        fixKstHour(23);

        assertTrue(service.isWebNotificationAllowed(1L, "CRITICAL"));
    }

    @Test
    void 야간모드여도_주간시간에는_정상적으로_발송된다() {
        stubSetting("NIGHT_MODE", true);
        stubSetting("RISK_ORANGE_WEB", null);
        fixKstHour(14);

        assertTrue(service.isWebNotificationAllowed(1L, "HIGH"));
    }
}
