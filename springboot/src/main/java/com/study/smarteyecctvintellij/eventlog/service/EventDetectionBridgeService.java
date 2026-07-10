/**
 * [김도희] AI/CCTV 감지 콜백 브릿지
 * FallEventCallback 형식 페이로드를 EventIngestRequestVO로 변환 후 ingest 파이프라인 호출
 * 신뢰도 0.5 미만은 이벤트 로그 생략
 */
package com.study.smarteyecctvintellij.eventlog.service;

import com.study.smarteyecctvintellij.camera.mapper.CameraMapper;
import com.study.smarteyecctvintellij.camera.vo.CameraAiVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventDetectionCallbackVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventIngestRequestVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventProcessResultVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class EventDetectionBridgeService {

    private static final double MIN_CONFIDENCE = 0.5;

    // outdoor(ca_type=3, ca_number=3)의 "낙상 감지"와 indoor(ca_type=2, ca_number=2)의
    // "응급상황"은 둘 다 동일한 FallDetector(낙상/발작/장시간낙상/의식불명)를 사용한다.
    // (cameraTypes.js 옵션 순서 기준)
    private record CaOption(int caType, int caNumber) {}
    private static final Set<CaOption> FALL_CA_OPTIONS = Set.of(
            new CaOption(3, 3), new CaOption(2, 2)
    );
    private static final Set<String> FALL_EVENT_TYPES = Set.of(
            "FALL_DETECTED", "SEIZURE_DETECTED", "PROLONGED_FALL", "UNCONSCIOUS_SUSPECTED"
    );

    private static final Map<String, String> EVENT_TYPE_TO_CODE = Map.ofEntries(
            Map.entry("FALL_DETECTED", "alert"),
            Map.entry("SEIZURE_DETECTED", "alert"),
            Map.entry("PROLONGED_FALL", "alert"),
            Map.entry("UNCONSCIOUS_SUSPECTED", "alert"),
            Map.entry("FIRE_DETECTED", "alert"),
            Map.entry("VEHICLE_DETECTED", "vehicle"),
            Map.entry("VEHICLE_ENTRY_DETECTED", "vehicle"),
            Map.entry("VEHICLE_EXIT_DETECTED", "vehicle"),
            Map.entry("ILLEGAL_PARKING_DETECTED", "vehicle"),
            Map.entry("PERSON_DETECTED", "person"),
            Map.entry("PERSON_ENTRY_DETECTED", "person"),
            Map.entry("PERSON_EXIT_DETECTED", "person"),
            Map.entry("INTRUSION_DETECTED", "shield"),
            Map.entry("LOITERING_DETECTED", "shield"),
            Map.entry("UNREGISTERED_FACE_DETECTED", "shield"),
            Map.entry("NO_MASK_DETECTED", "alert"),
            Map.entry("CROWD_DETECTED", "alert"),
            Map.entry("SYSTEM_ALERT", "alert")
    );

    private final EventIngestService eventIngestService;
    private final CameraMapper cameraMapper;

    /** 이벤트 로그 생략 사유 — 컨트롤러 응답 메시지를 구분하는 데 사용 */
    public enum SkipReason { LOW_CONFIDENCE, FALL_NOT_REGISTERED }

    /** 처리 결과: result가 null이면 skipReason에 생략 사유가 채워진다 */
    public record DetectionOutcome(EventProcessResultVO result, SkipReason skipReason) {
        static DetectionOutcome ingested(EventProcessResultVO result) {
            return new DetectionOutcome(result, null);
        }
        static DetectionOutcome skipped(SkipReason reason) {
            return new DetectionOutcome(null, reason);
        }
    }

    public DetectionOutcome handleDetection(EventDetectionCallbackVO callback) {
        if (callback.getCameraId() == null) {
            throw new IllegalArgumentException("cameraId는 필수입니다.");
        }
        if (callback.getConfidence() != null && callback.getConfidence() < MIN_CONFIDENCE) {
            log.info("감지 신뢰도 미달로 이벤트 로그 생략 - cameraId: {}, confidence: {}",
                    callback.getCameraId(), callback.getConfidence());
            return DetectionOutcome.skipped(SkipReason.LOW_CONFIDENCE);
        }

        String rawType = callback.getEventType() != null ? callback.getEventType() : "FALL_DETECTED";

        if (FALL_EVENT_TYPES.contains(rawType) && !isFallDetectionActive(callback.getCameraId())) {
            log.info("카메라 낙상 감지 미등록으로 이벤트 로그 생략 - cameraId: {}, type: {}",
                    callback.getCameraId(), rawType);
            return DetectionOutcome.skipped(SkipReason.FALL_NOT_REGISTERED);
        }
        String eventTypeCode = EVENT_TYPE_TO_CODE.getOrDefault(rawType, "alert");
        Long cameraId = callback.getCameraId();

        String title = buildTitle(rawType);
        EventIngestRequestVO request = new EventIngestRequestVO();
        request.setCameraId(cameraId);
        request.setEventTypeCode(eventTypeCode);
        request.setEventTitle(title);
        request.setEventMessage(title);
        request.setConfidence(callback.getConfidence());
        // locationName/sourceName은 EventIngestService에서 카메라 정보 기준으로 채워짐
        request.setImageUrl(callback.getImageUrl());
        request.setVideoUrl(callback.getVideoUrl());
        request.setDetectedAt(LocalDateTime.now());
        request.setPlateNumber(callback.getPlateNumber());
        request.setVehicleType(callback.getVehicleType());
        request.setVehicleColor(callback.getVehicleColor());
        request.setIsBlacklist(callback.getIsBlacklist() != null ? callback.getIsBlacklist() : "N");

        EventProcessResultVO result = eventIngestService.ingest(request);
        log.info("감지 이벤트 ingest 완료 - cameraId: {}, eventId: {}, type: {}",
                cameraId, result.getEventId(), rawType);
        return DetectionOutcome.ingested(result);
    }

    private boolean isFallDetectionActive(Long cameraId) {
        List<CameraAiVO> aiList = cameraMapper.selectCameraAiByCameraId(cameraId);
        return aiList.stream().anyMatch(ai ->
                FALL_CA_OPTIONS.contains(new CaOption(ai.getCaType(), ai.getCaNumber()))
                        && Boolean.TRUE.equals(ai.getIsActive()));
    }

    private String buildTitle(String eventType) {
        return switch (eventType) {
            case "FALL_DETECTED" -> "낙상 감지";
            case "SEIZURE_DETECTED" -> "발작 감지";
            case "PROLONGED_FALL" -> "장시간 낙상";
            case "UNCONSCIOUS_SUSPECTED" -> "의식불명 의심";
            case "VEHICLE_DETECTED" -> "차량 감지";
            case "VEHICLE_ENTRY_DETECTED" -> "입차 감지";
            case "VEHICLE_EXIT_DETECTED" -> "출차 감지";
            case "ILLEGAL_PARKING_DETECTED" -> "불법주차 감지";
            case "PERSON_DETECTED" -> "사람 감지";
            case "PERSON_ENTRY_DETECTED" -> "출입자 입장 감지";
            case "PERSON_EXIT_DETECTED" -> "출입자 퇴장 감지";
            case "INTRUSION_DETECTED" -> "침입 감지";
            case "LOITERING_DETECTED" -> "배회 감지";
            case "UNREGISTERED_FACE_DETECTED" -> "미등록 인물 감지";
            case "NO_MASK_DETECTED" -> "마스크 미착용 감지";
            case "CROWD_DETECTED" -> "혼잡도 감지";
            case "FIRE_DETECTED" -> "화재 감지";
            default -> "이벤트 감지";
        };
    }

}
