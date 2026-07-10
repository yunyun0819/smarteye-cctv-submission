package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.eventlog.vo.EventClassificationRequestVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventClassificationResultVO;
import com.study.smarteyecctvintellij.notification.vo.AiFilterRequestVO;
import com.study.smarteyecctvintellij.notification.vo.AiFilterResponseVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * AiFilterService가 실제로 동작하는 /event/classify 엔드포인트를 호출하고
 * riskScore/predictedSeverity를 알림 우선순위(level)로 정확히 매핑하는지 검증
 */
class AiFilterServiceTest {

    @Mock
    private RestTemplate restTemplate;

    private AiFilterService aiFilterService;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
        aiFilterService = new AiFilterService(restTemplate);
        ReflectionTestUtils.setField(aiFilterService, "aiServerUrl", "http://localhost:8001");
    }

    @Test
    void event_classify_엔드포인트를_호출한다() {
        mockClassifyResponse(20, "정상");

        aiFilterService.predict(request("FALL_DETECTED", 10, 0));

        verify(restTemplate).postForObject(
                eq("http://localhost:8001/event/classify"), any(), eq(EventClassificationResultVO.class));
    }

    @Test
    void riskScore가_높으면_CRITICAL로_매핑된다() {
        mockClassifyResponse(90, "위험");

        AiFilterResponseVO result = aiFilterService.predict(request("FALL_DETECTED", 23, 5));

        assertEquals("CRITICAL", result.getLevel());
        assertEquals(0.9, result.getScore());
        assertTrue(result.isRecommend()); // 응급 알림은 AI 점수와 무관하게 항상 발송
    }

    @Test
    void riskScore가_낮으면_LOW로_매핑된다() {
        mockClassifyResponse(10, "정상");

        AiFilterResponseVO result = aiFilterService.predict(request("FALL_DETECTED", 14, 0));

        assertEquals("LOW", result.getLevel());
    }

    @Test
    void AI_서버_연결_실패시_HIGH로_안전하게_폴백하고_알림은_계속_추천된다() {
        when(restTemplate.postForObject(anyString(), any(), eq(EventClassificationResultVO.class)))
                .thenThrow(new RestClientException("connection refused"));

        AiFilterResponseVO result = aiFilterService.predict(request("FALL_DETECTED", 3, 0));

        assertEquals("HIGH", result.getLevel());
        assertTrue(result.isRecommend());
    }

    @Test
    void FALL_DETECTED는_alert_카테고리로_분류_요청된다() {
        mockClassifyResponse(50, "경고");

        aiFilterService.predict(request("FALL_DETECTED", 10, 0));

        ArgumentCaptor<EventClassificationRequestVO> captor = ArgumentCaptor.forClass(EventClassificationRequestVO.class);
        verify(restTemplate).postForObject(anyString(), captor.capture(), eq(EventClassificationResultVO.class));
        assertEquals("alert", captor.getValue().getEventType());
    }

    private void mockClassifyResponse(int riskScore, String severity) {
        EventClassificationResultVO response = new EventClassificationResultVO();
        response.setRiskScore(riskScore);
        response.setPredictedSeverity(severity);
        response.setAiReason("테스트 사유");
        when(restTemplate.postForObject(anyString(), any(), eq(EventClassificationResultVO.class)))
                .thenReturn(response);
    }

    private AiFilterRequestVO request(String eventType, int hour, int frequency1h) {
        AiFilterRequestVO request = new AiFilterRequestVO();
        request.setEventType(eventType);
        request.setHour(hour);
        request.setFrequency1h(frequency1h);
        return request;
    }
}
