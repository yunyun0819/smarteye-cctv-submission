package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.notification.mapper.NotificationMapper;
import com.study.smarteyecctvintellij.notification.mapper.NotificationSettingMapper;
import com.study.smarteyecctvintellij.notification.vo.AiFilterResponseVO;
import com.study.smarteyecctvintellij.notification.vo.FallEventCallbackVO;
import com.study.smarteyecctvintellij.notification.vo.NotificationDto;
import com.study.smarteyecctvintellij.notification.vo.NotificationVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * 알림 중복 억제 + 발생 횟수 카운트 + AI 우선순위 연동 동작 검증
 * - 같은 카메라·같은 유형 재감지가 window-seconds(기본 30초) 이내면 새 알림 대신 duplicateCount만 증가하는지
 * - 설정값 단위가 초(seconds)인지
 * - 우선순위(priority)가 AiFilterService(/event/classify) 응답을 따라가는지
 */
class NotificationServiceDedupTest {

    @Mock
    private NotificationMapper notificationMapper;
    @Mock
    private NotificationSettingMapper notificationSettingMapper;
    @Mock
    private NotificationSettingService notificationSettingService;
    @Mock
    private AiFilterService aiFilterService;
    @Mock
    private SseNotificationService sseNotificationService;
    @Mock
    private EmergencyTrackingService emergencyTrackingService;

    private NotificationService notificationService;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
        notificationService = new NotificationService(
                notificationMapper, notificationSettingMapper, notificationSettingService, aiFilterService,
                sseNotificationService, emergencyTrackingService);
        // application.yaml: notification.dedup.window-seconds 기본값(30)과 동일하게 주입
        ReflectionTestUtils.setField(notificationService, "dedupWindowSeconds", 30);

        when(notificationSettingMapper.selectUserIdsByEnabledType("FALL_DETECTED"))
                .thenReturn(List.of(1L));
        // 야간모드/위험도별 채널 설정은 기본적으로 허용 상태로 두고, 이 정책 자체는 별도 테스트에서 검증
        when(notificationSettingService.isWebNotificationAllowed(anyLong(), anyString()))
                .thenReturn(true);
        when(notificationMapper.insertNotification(any())).thenReturn(1);
        when(notificationMapper.selectRecentByTypeAndCamera(anyLong(), anyString(), any()))
                .thenReturn(List.of());

        AiFilterResponseVO aiResult = new AiFilterResponseVO();
        aiResult.setLevel("HIGH");
        aiResult.setScore(0.8);
        aiResult.setRecommend(true);
        aiResult.setMessage("AI 분류 사유");
        when(aiFilterService.predict(any())).thenReturn(aiResult);
    }

    @Test
    void 윈도우_밖이면_중복이_아니라_정상_전송되고_AI_우선순위가_적용된다() {
        FallEventCallbackVO event = fallEvent(100L, 0.9);
        int notified = notificationService.processFallEvent(event);

        assertEquals(1, notified);
        ArgumentCaptor<NotificationVO> captor = ArgumentCaptor.forClass(NotificationVO.class);
        verify(notificationMapper, times(1)).insertNotification(captor.capture());
        assertEquals("HIGH", captor.getValue().getPriority());
        assertEquals("AI 분류 사유", captor.getValue().getAiSummary());
        verify(sseNotificationService, times(1)).sendToUser(anyLong(), any());
    }

    @Test
    void 알림_생성시_카메라명_위치가_상세모달용으로_채워진다() {
        when(notificationMapper.selectCameraNameLocation(100L))
                .thenReturn(Map.of("name", "CAM-03", "location", "3층 복도"));

        notificationService.processFallEvent(fallEvent(100L, 0.9));

        ArgumentCaptor<NotificationVO> captor = ArgumentCaptor.forClass(NotificationVO.class);
        verify(notificationMapper).insertNotification(captor.capture());
        assertEquals("CAM-03", captor.getValue().getCameraName());
        assertEquals("3층 복도", captor.getValue().getLocationName());
    }

    @Test
    void 윈도우_안에_동일_카메라_동일_유형_알림이_있으면_새로_만들지_않고_발생횟수만_증가한다() {
        NotificationVO existing = new NotificationVO();
        existing.setNotificationId(555L);
        existing.setUserId(1L);
        existing.setNotificationType("FALL_DETECTED");
        existing.setDuplicateCount(1);
        when(notificationMapper.selectRecentByTypeAndCamera(eq(100L), eq("FALL_DETECTED"), any()))
                .thenReturn(List.of(existing));

        FallEventCallbackVO event = fallEvent(100L, 0.9);
        int notified = notificationService.processFallEvent(event);

        assertEquals(0, notified);
        verify(notificationMapper, never()).insertNotification(any());
        verify(notificationMapper, times(1)).incrementDuplicateCount(555L);

        ArgumentCaptor<NotificationDto> dtoCaptor = ArgumentCaptor.forClass(NotificationDto.class);
        verify(sseNotificationService, times(1)).sendToUser(eq(1L), dtoCaptor.capture());
        assertEquals(2, dtoCaptor.getValue().getDuplicateCount()); // 1 -> 2회로 증가해 프론트에 전송
    }

    @Test
    void 조회_시_since_파라미터는_현재시각에서_window_seconds를_뺀_초단위_값이다() {
        LocalDateTime before = LocalDateTime.now();
        notificationService.processFallEvent(fallEvent(100L, 0.9));
        LocalDateTime after = LocalDateTime.now();

        ArgumentCaptor<LocalDateTime> sinceCaptor = ArgumentCaptor.forClass(LocalDateTime.class);
        verify(notificationMapper).selectRecentByTypeAndCamera(eq(100L), eq("FALL_DETECTED"), sinceCaptor.capture());
        LocalDateTime since = sinceCaptor.getValue();

        // since 는 "지금 - 30초" 이어야 한다 (분 단위가 아니라 초 단위로 계산됨을 검증)
        assertFalse(since.isBefore(before.minusSeconds(31)));
        assertFalse(since.isAfter(after.minusSeconds(29)));
    }

    @Test
    void 다른_카메라의_감지는_중복으로_취급되지_않는다() {
        int notified = notificationService.processFallEvent(fallEvent(200L, 0.9));

        assertEquals(1, notified);
        verify(notificationMapper).selectRecentByTypeAndCamera(eq(200L), eq("FALL_DETECTED"), any());
    }

    @Test
    void 테스트_알림은_사용자_실제_카메라가_있으면_그_이름_위치_신뢰도가_채워진다() {
        when(notificationMapper.selectFirstCameraId("1")).thenReturn(300L);
        when(notificationMapper.selectCameraNameLocation(300L))
                .thenReturn(Map.of("name", "CAM-03", "location", "3층 복도"));

        notificationService.sendTestNotifications(1L, List.of(testItem("FALL_DETECTED", "낙상 감지")), null);

        ArgumentCaptor<NotificationVO> captor = ArgumentCaptor.forClass(NotificationVO.class);
        verify(notificationMapper).insertNotification(captor.capture());
        assertEquals(300L, captor.getValue().getCameraId());
        assertEquals("CAM-03", captor.getValue().getCameraName());
        assertEquals("3층 복도", captor.getValue().getLocationName());
        assertEquals(0.95, captor.getValue().getConfidence());
    }

    @Test
    void 테스트_알림은_사용자_카메라가_없으면_더미_샘플값으로_채워진다() {
        when(notificationMapper.selectFirstCameraId("1")).thenReturn(null);

        notificationService.sendTestNotifications(1L, List.of(testItem("FALL_DETECTED", "낙상 감지")), null);

        ArgumentCaptor<NotificationVO> captor = ArgumentCaptor.forClass(NotificationVO.class);
        verify(notificationMapper).insertNotification(captor.capture());
        assertNull(captor.getValue().getCameraId());
        assertEquals("TEST-CAM-01", captor.getValue().getCameraName());
        assertEquals("테스트 구역", captor.getValue().getLocationName());
        assertEquals(0.95, captor.getValue().getConfidence());
    }

    private com.study.smarteyecctvintellij.notification.vo.TestNotificationRequestVO.Item testItem(String type, String label) {
        var item = new com.study.smarteyecctvintellij.notification.vo.TestNotificationRequestVO.Item();
        item.setType(type);
        item.setLabel(label);
        return item;
    }

    private FallEventCallbackVO fallEvent(Long cameraId, double confidence) {
        FallEventCallbackVO event = new FallEventCallbackVO();
        event.setCameraId(cameraId);
        event.setEventType("FALL_DETECTED");
        event.setConfidence(confidence);
        return event;
    }
}
