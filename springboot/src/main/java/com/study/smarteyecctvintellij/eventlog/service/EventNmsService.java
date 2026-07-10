/**
 * [김도희] NMS 중복 이벤트 제거 서비스
 * 동일 카메라·동일 유형·시간 윈도우 내 중복 감지
 * event_duplicate_group 생성, el_is_duplicate / el_duplicate_group_id 업데이트
 */
package com.study.smarteyecctvintellij.eventlog.service;

import com.study.smarteyecctvintellij.eventlog.mapper.EventLogMapper;
import com.study.smarteyecctvintellij.eventlog.util.EventSeverityUtil;
import com.study.smarteyecctvintellij.eventlog.vo.EventDuplicateGroupVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

@Slf4j
@Service
@RequiredArgsConstructor
public class EventNmsService {

    private final EventLogMapper eventLogMapper;

    @Value("${eventlog.nms.window-seconds:60}")
    private int windowSeconds;

    public NmsProcessResult process(Long eventId) {
        EventLogVO event = eventLogMapper.selectEventById(eventId);
        if (event == null) {
            throw new IllegalArgumentException("이벤트를 찾을 수 없습니다: " + eventId);
        }
        if (event.getCameraId() == null || event.getEventTypeCode() == null) {
            return new NmsProcessResult(false, null);
        }

        LocalDateTime detectedAt = event.getDetectedAt() != null ? event.getDetectedAt() : LocalDateTime.now();
        LocalDateTime from = detectedAt.minusSeconds(windowSeconds);

        List<EventLogVO> recentEvents = eventLogMapper.selectRecentEventsForNms(
                event.getCameraId(), event.getEventTypeCode(), from, detectedAt);

        List<EventLogVO> others = recentEvents.stream()
                .filter(e -> !Objects.equals(e.getEventId(), eventId))
                .toList();

        if (others.isEmpty()) {
            return new NmsProcessResult(false, event.getDuplicateGroupId());
        }

        Long existingGroupId = others.stream()
                .map(EventLogVO::getDuplicateGroupId)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);

        if (existingGroupId != null) {
            eventLogMapper.incrementDuplicateGroupCount(existingGroupId, detectedAt);
            eventLogMapper.updateEventDuplicate(eventId, "Y", existingGroupId);
            log.info("NMS 중복 그룹 추가 - eventId: {}, groupId: {}", eventId, existingGroupId);
            return new NmsProcessResult(true, existingGroupId);
        }

        List<EventLogVO> groupMembers = new ArrayList<>(others);
        groupMembers.add(event);
        EventLogVO mainEvent = selectMainEvent(groupMembers);

        LocalDateTime firstDetected = groupMembers.stream()
                .map(EventLogVO::getDetectedAt)
                .filter(Objects::nonNull)
                .min(LocalDateTime::compareTo)
                .orElse(detectedAt);

        EventDuplicateGroupVO group = new EventDuplicateGroupVO();
        group.setMainEventId(mainEvent.getEventId());
        group.setDuplicateCount(groupMembers.size());
        group.setEventTypeCode(event.getEventTypeCode());
        group.setLocationName(event.getLocationName());
        group.setFirstDetectedAt(firstDetected);
        group.setLastDetectedAt(detectedAt);
        group.setCreatedAt(LocalDateTime.now());
        eventLogMapper.insertDuplicateGroup(group);

        for (EventLogVO member : groupMembers) {
            boolean duplicate = !Objects.equals(member.getEventId(), mainEvent.getEventId());
            eventLogMapper.updateEventDuplicate(
                    member.getEventId(),
                    duplicate ? "Y" : "N",
                    group.getDuplicateGroupId()
            );
        }

        boolean currentIsDuplicate = !Objects.equals(eventId, mainEvent.getEventId());
        log.info("NMS 그룹 생성 - mainEventId: {}, groupId: {}, count: {}",
                mainEvent.getEventId(), group.getDuplicateGroupId(), groupMembers.size());
        return new NmsProcessResult(currentIsDuplicate, group.getDuplicateGroupId());
    }

    public int processRecentUnprocessed() {
        LocalDateTime since = LocalDateTime.now().minusMinutes(10);
        int processed = 0;
        for (Long eventId : eventLogMapper.selectEventIdsWithoutDuplicateGroup(since, 100)) {
            process(eventId);
            processed++;
        }
        return processed;
    }

    private EventLogVO selectMainEvent(List<EventLogVO> events) {
        // 심각도 높은 순 → 동점이면 최근 감지 시각 우선
        return events.stream()
                .max(Comparator
                        .comparingInt(this::severityRank)
                        .thenComparing(e -> e.getDetectedAt() != null ? e.getDetectedAt() : LocalDateTime.MIN))
                .orElse(events.getFirst());
    }

    /** 중복 그룹 대표 이벤트: 심각도가 가장 높은 건을 우선 선택 */
    private int severityRank(EventLogVO event) {
        return EventSeverityUtil.severityRank(event.getSeverity());
    }

    public record NmsProcessResult(boolean duplicate, Long duplicateGroupId) {
    }
}
