/**
 * [김도희] 이벤트 수신 파이프라인
 * event_log INSERT(el_is_duplicate 'N' 고정) → AI 심각도 분류 순서로 실행.
 * 중복 여부는 여기서 자동 처리하지 않고, 중복관리 담당자가 AI(NMS) 처리를
 * 별도로 트리거할 때까지 'N'으로 남겨둔다 (EventNmsService, POST /nms/process 참고).
 */
package com.study.smarteyecctvintellij.eventlog.service;

import com.study.smarteyecctvintellij.camera.mapper.CameraMapper;
import com.study.smarteyecctvintellij.camera.vo.CameraVO;
import com.study.smarteyecctvintellij.eventlog.mapper.EventLogMapper;
import com.study.smarteyecctvintellij.eventlog.vo.EventClassificationResultVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventIngestRequestVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventProcessResultVO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class EventIngestService {

    // etc_event_type_id 고정 매핑: 차량=1, 사람=2, 알림(화재 등)=3, 보안(침입 등)=4
    private static final Map<String, Long> CODE_TO_EVENT_TYPE_ID = Map.of(
            "vehicle", 1L,
            "person", 2L,
            "alert", 3L,
            "shield", 4L
    );

    private final EventLogMapper eventLogMapper;
    private final CameraMapper cameraMapper;
    private final EventClassificationService classificationService;

    @Transactional
    public EventProcessResultVO ingest(EventIngestRequestVO request) {
        validate(request);

        Long eventTypeId = CODE_TO_EVENT_TYPE_ID.get(request.getEventTypeCode());
        if (eventTypeId == null) {
            // 고정 매핑 외 코드는 기존처럼 event_type_code 테이블에서 조회
            eventTypeId = eventLogMapper.selectEventTypeIdByCode(request.getEventTypeCode());
        }
        if (eventTypeId == null) {
            throw new IllegalArgumentException("알 수 없는 이벤트 유형: " + request.getEventTypeCode());
        }

        CameraVO camera = cameraMapper.selectCameraById(request.getCameraId());
        if (camera == null) {
            throw new IllegalArgumentException("존재하지 않는 카메라입니다: " + request.getCameraId());
        }

        EventLogVO event = new EventLogVO();
        event.setCameraId(request.getCameraId());
        event.setEventTypeId(eventTypeId);
        // 분류 전 임시값 — classifyEvent()에서 갱신됨
        event.setSeverity("정상");
        event.setStatus("미처리");
        event.setEventTitle(request.getEventTitle());
        event.setEventMessage(request.getEventMessage());
        // el_location_name: 카메라 위치 이름, el_source_name: 카메라 이름
        event.setLocationName(camera.getCLocation());
        event.setSourceName(camera.getCName());
        event.setImageUrl(request.getImageUrl());
        event.setVideoUrl(request.getVideoUrl());
        event.setDetectedAt(request.getDetectedAt() != null ? request.getDetectedAt() : LocalDateTime.now());
        event.setIsDuplicate("N");
        event.setPlateNumber(request.getPlateNumber());
        event.setVehicleType(request.getVehicleType());
        event.setVehicleColor(request.getVehicleColor());
        event.setIsBlacklist(request.getIsBlacklist() != null ? request.getIsBlacklist() : "N");
        event.setConfidence(request.getConfidence());

        eventLogMapper.insertEventLog(event);

        EventClassificationResultVO classification = classificationService.classifyEvent(
                event.getEventId(), request.getAiModel());

        EventProcessResultVO result = new EventProcessResultVO();
        result.setEventId(event.getEventId());
        result.setSeverity(classification.getPredictedSeverity());
        // 중복 여부는 아직 판정 전 — el_is_duplicate는 'N'으로 남아있고,
        // 중복관리 담당자가 AI(NMS) 처리를 트리거하면 그때 갱신된다.
        result.setDuplicate(false);
        result.setDuplicateGroupId(null);
        result.setClassification(classification);
        return result;
    }

    private void validate(EventIngestRequestVO request) {
        if (request.getCameraId() == null) {
            throw new IllegalArgumentException("cameraId는 필수입니다.");
        }
        if (request.getEventTypeCode() == null || request.getEventTypeCode().isBlank()) {
            throw new IllegalArgumentException("eventTypeCode는 필수입니다.");
        }
        if (request.getEventTitle() == null || request.getEventTitle().isBlank()) {
            throw new IllegalArgumentException("eventTitle은 필수입니다.");
        }
    }
}
