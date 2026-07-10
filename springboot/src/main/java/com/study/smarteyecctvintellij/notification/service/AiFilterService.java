package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.eventlog.util.EventSeverityUtil;
import com.study.smarteyecctvintellij.eventlog.vo.EventClassificationRequestVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventClassificationResultVO;
import com.study.smarteyecctvintellij.notification.vo.AiFilterRequestVO;
import com.study.smarteyecctvintellij.notification.vo.AiFilterResponseVO;
import com.study.smarteyecctvintellij.notification.vo.FallDetectStartVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class AiFilterService {

    private final RestTemplate restTemplate;

    @Value("${ai.server-url}")
    private String aiServerUrl;

    @Value("${server.callback-url}")
    private String serverCallbackUrl;

    /**
     * Python FastAPI /event/classify에 알림 중요도 예측 요청
     * 응급(낙상/발작 등) 알림은 항상 발송하고, AI는 우선순위(priority)만 조정한다 —
     * 생명과 관련된 알림을 AI 판단으로 억제하지 않기 위해 recommend는 항상 true로 고정.
     * 서버 연결 실패 시 기본값(HIGH, recommend=true)으로 폴백하여 알림 누락 방지
     */
    public AiFilterResponseVO predict(AiFilterRequestVO request) {
        try {
            String url = aiServerUrl + "/event/classify";
            EventClassificationRequestVO classifyRequest = new EventClassificationRequestVO(
                    resolveClassifyEventType(request.getEventType()),
                    request.getHour(),
                    request.getFrequency1h(),
                    request.getLocation(),
                    "SGDRegressor",
                    "N");
            EventClassificationResultVO result = restTemplate.postForObject(
                    url, classifyRequest, EventClassificationResultVO.class);

            AiFilterResponseVO response = new AiFilterResponseVO();
            response.setScore(Math.max(0, Math.min(100, result.getRiskScore())) / 100.0);
            response.setRecommend(true);
            response.setMessage(result.getAiReason());
            response.setLevel(priorityFromSeverity(result.getPredictedSeverity()));
            log.info("AI 필터 결과 - 이벤트: {}, riskScore: {}, level: {}",
                    request.getEventType(), result.getRiskScore(), response.getLevel());
            return response;
        } catch (Exception e) {
            log.warn("AI 서버 연결 실패, 기본값(HIGH, 전송)으로 폴백: {}", e.getMessage());
            AiFilterResponseVO fallback = new AiFilterResponseVO();
            fallback.setScore(1.0);
            fallback.setRecommend(true);
            fallback.setLevel("HIGH");
            fallback.setMessage("AI 서버 미응답 - 기본 우선순위 적용");
            return fallback;
        }
    }

    /** notification 알림유형 → /event/classify 4대 카테고리(person/vehicle/alert/shield) 매핑 */
    private String resolveClassifyEventType(String notificationType) {
        if (notificationType == null) {
            return "alert";
        }
        return switch (notificationType) {
            case "VEHICLE_DETECTED" -> "vehicle";
            case "PERSON_DETECTED" -> "person";
            case "INTRUSION_DETECTED" -> "shield";
            default -> "alert"; // FALL_DETECTED, SEIZURE_DETECTED, PROLONGED_FALL, UNCONSCIOUS_SUSPECTED, FIRE_DETECTED, SYSTEM_ALERT
        };
    }

    /** AI 4단계 심각도(정상/주의/경고/위험) → 알림 priority(LOW/MEDIUM/HIGH/CRITICAL) */
    private String priorityFromSeverity(String severity) {
        return switch (EventSeverityUtil.normalizeLabel(severity)) {
            case "위험" -> "CRITICAL";
            case "경고" -> "HIGH";
            case "주의" -> "MEDIUM";
            default -> "LOW";
        };
    }

    /**
     * Python AI 서버에 낙상 감지 시작 요청
     * callbackUrl: 낙상 감지 시 Python이 호출할 Spring Boot 내부 엔드포인트
     */
    public boolean startFallDetect(FallDetectStartVO req) {
        try {
            String callbackUrl = serverCallbackUrl + "/api/notifications/fall-event";
            // [김도희] 감지 시 이벤트 로그에도 기록되도록 ingest 콜백 URL을 Python에 전달
            String eventIngestUrl = serverCallbackUrl + "/api/events/detection-callback";
            Map<String, Object> body = new HashMap<>();
            body.put("cameraId", req.getCameraId());
            body.put("rtspUrl", req.getRtspUrl());
            body.put("callbackUrl", callbackUrl);
            body.put("eventIngestUrl", eventIngestUrl);
            restTemplate.postForObject(aiServerUrl + "/fall-detect/start", body, Map.class);
            log.info("낙상 감지 시작 요청 - cameraId: {}", req.getCameraId());
            return true;
        } catch (Exception e) {
            log.error("낙상 감지 시작 요청 실패: {}", e.getMessage());
            return false;
        }
    }

    /**
     * Python AI 서버에 낙상 감지 중지 요청
     */
    public boolean stopFallDetect(Long cameraId) {
        try {
            restTemplate.postForObject(aiServerUrl + "/fall-detect/stop/" + cameraId, null, Map.class);
            log.info("낙상 감지 중지 요청 - cameraId: {}", cameraId);
            return true;
        } catch (Exception e) {
            log.error("낙상 감지 중지 요청 실패: {}", e.getMessage());
            return false;
        }
    }
}
