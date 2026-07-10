/**
 * [김도희] 이벤트 자동 분류 서비스
 * smarteye-cctv-fastapi POST /event/classify 호출 (SGDRegressor/SGDRegressor-PA)
 * 실패 시 규칙 기반 폴백 → event_ai_classification 저장, el_severity 업데이트
 */
package com.study.smarteyecctvintellij.eventlog.service;

import com.study.smarteyecctvintellij.eventlog.mapper.EventLogMapper;
import com.study.smarteyecctvintellij.eventlog.util.EventSeverityUtil;
import com.study.smarteyecctvintellij.eventlog.vo.EventAiClassificationVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventClassificationRequestVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventClassificationResultVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.Locale;

@Slf4j
@Service
@RequiredArgsConstructor
public class EventClassificationService {

    private static final String MODEL_SGD = "SGDRegressor";
    private static final String MODEL_SGD_PA = "SGDRegressor-PA";

    private final EventLogMapper eventLogMapper;
    private final RestTemplate restTemplate;

    @Value("${ai.server-url}")
    private String aiServerUrl;

    @Value("${eventlog.classification.default-model:SGDRegressor}")
    private String defaultModel;

    public EventClassificationResultVO classifyEvent(Long eventId, String modelName) {
        EventLogVO event = eventLogMapper.selectEventById(eventId);
        if (event == null) {
            throw new IllegalArgumentException("이벤트를 찾을 수 없습니다: " + eventId);
        }

        String resolvedModel = resolveModel(modelName);
        LocalDateTime detectedAt = event.getDetectedAt() != null ? event.getDetectedAt() : LocalDateTime.now();
        int frequency1h = eventLogMapper.countEventsInLastHour(
                event.getCameraId(),
                event.getEventTypeCode(),
                detectedAt.minusHours(1)
        );

        EventClassificationRequestVO request = new EventClassificationRequestVO(
                event.getEventTypeCode(),
                detectedAt.getHour(),
                frequency1h,
                event.getLocationName(),
                resolvedModel,
                event.getIsBlacklist()
        );

        EventClassificationResultVO result = callAiServer(request);
        saveClassification(eventId, result);
        eventLogMapper.updateEventSeverity(eventId, result.getPredictedSeverity());

        log.info("이벤트 분류 완료 - eventId: {}, model: {}, severity: {}",
                eventId, result.getModelName(), result.getPredictedSeverity());
        return result;
    }

    public int classifyPendingEvents(String modelName) {
        int processed = 0;
        for (Long eventId : eventLogMapper.selectUnclassifiedEventIds(100)) {
            classifyEvent(eventId, modelName);
            processed++;
        }
        return processed;
    }

    private EventClassificationResultVO callAiServer(EventClassificationRequestVO request) {
        try {
            String url = aiServerUrl + "/event/classify";
            EventClassificationResultVO response = restTemplate.postForObject(
                    url, request, EventClassificationResultVO.class);
            if (response != null && response.getPredictedSeverity() != null) {
                response.setModelName(resolveModel(response.getModelName() != null
                        ? response.getModelName() : request.getModel()));
                return finalizeResult(response);
            }
        } catch (Exception e) {
            log.warn("AI 분류 서버 연결 실패, 규칙 기반 폴백 적용: {}", e.getMessage());
        }
        return classifyLocally(request);
    }

    private EventClassificationResultVO classifyLocally(EventClassificationRequestVO request) {
        String eventType = request.getEventType() != null ? request.getEventType() : "alert";
        boolean blacklist = "Y".equalsIgnoreCase(request.getIsBlacklist());
        boolean night = request.getHour() >= 22 || request.getHour() < 6;
        boolean repeat = request.getFrequency1h() >= 3;

        EventClassificationResultVO result = new EventClassificationResultVO();
        result.setModelName(resolveModel(request.getModel()));
        result.setPredictedType(eventType);

        if (blacklist) {
            result.setRiskScore(92);
            result.setConfidenceScore(0.94);
            result.setAiReason("블랙리스트 차량 감지");
        } else if ("alert".equals(eventType) || "shield".equals(eventType)) {
            result.setRiskScore(repeat || night ? 82 : 68);
            result.setConfidenceScore(0.81);
            result.setAiReason(repeat ? "동일 유형 반복 발생" : "경보 이벤트 감지");
        } else if ("vehicle".equals(eventType)) {
            result.setRiskScore(20);
            result.setConfidenceScore(0.86);
            result.setAiReason("일반 차량 통과");
        } else {
            result.setRiskScore(night ? 55 : 18);
            result.setConfidenceScore(0.78);
            result.setAiReason(night ? "야간 인원 감지" : "일반 이벤트");
        }
        return finalizeResult(result);
    }

    private EventClassificationResultVO finalizeResult(EventClassificationResultVO result) {
        result.setPredictedSeverity(EventSeverityUtil.fromRiskScore(result.getRiskScore()));
        return result;
    }

    private void saveClassification(Long eventId, EventClassificationResultVO result) {
        EventAiClassificationVO classification = new EventAiClassificationVO();
        classification.setEventId(eventId);
        classification.setAiModelName(result.getModelName());
        classification.setPredictedType(result.getPredictedType());
        classification.setPredictedSeverity(result.getPredictedSeverity());
        classification.setConfidenceScore(BigDecimal.valueOf(result.getConfidenceScore())
                .setScale(4, RoundingMode.HALF_UP));
        classification.setRiskScore(result.getRiskScore());
        classification.setAiReason(result.getAiReason());
        classification.setClassifiedAt(LocalDateTime.now());
        eventLogMapper.insertAiClassification(classification);
    }

    private String resolveModel(String modelName) {
        if (modelName == null || modelName.isBlank()) {
            return defaultModel;
        }
        String stripped = modelName.trim();
        String normalized = stripped.toUpperCase(Locale.ROOT);
        if ("SGDREGRESSOR".equals(normalized)) {
            return MODEL_SGD;
        }
        if ("SGDREGRESSOR-PA".equals(normalized)) {
            return MODEL_SGD_PA;
        }
        if ("XGBOOST".equals(normalized)) {
            return MODEL_SGD;
        }
        if ("LIGHTGBM".equals(normalized)) {
            return MODEL_SGD_PA;
        }
        if (MODEL_SGD.equals(stripped) || MODEL_SGD_PA.equals(stripped)) {
            return stripped;
        }
        return defaultModel;
    }
}
