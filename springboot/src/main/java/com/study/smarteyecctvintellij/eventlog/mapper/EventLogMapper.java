/**
 * [김도희] 이벤트 로그 MyBatis 매퍼 인터페이스
 * event_log, event_ai_classification, event_duplicate_group, event_export_history 테이블 접근
 * SQL은 resources/mapper/eventLogMapper.xml 참고
 */
package com.study.smarteyecctvintellij.eventlog.mapper;

import com.study.smarteyecctvintellij.eventlog.vo.EventAiClassificationVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventDuplicateGroupVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventExportHistoryVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogDetailVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogFilterVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogStatsVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface EventLogMapper {

    List<EventLogVO> selectEventList(@Param("filter") EventLogFilterVO filter,
                                     @Param("offset") int offset,
                                     @Param("limit") int limit);

    int countEvents(@Param("filter") EventLogFilterVO filter);

    EventLogDetailVO selectEventDetail(@Param("eventId") Long eventId);

    EventLogStatsVO selectEventStats(@Param("filter") EventLogFilterVO filter);

    List<EventLogVO> selectEventListForExport(@Param("filter") EventLogFilterVO filter);

    int updateEventStatus(@Param("eventId") Long eventId, @Param("status") String status);

    int insertExportHistory(EventExportHistoryVO history);

    List<EventExportHistoryVO> selectExportHistoryByUserId(@Param("userId") Long userId,
                                                         @Param("limit") int limit);

    Long selectEventTypeIdByCode(@Param("eventTypeCode") String eventTypeCode);

    int insertEventLog(EventLogVO event);

    EventLogVO selectEventById(@Param("eventId") Long eventId);

    int updateEventSeverity(@Param("eventId") Long eventId, @Param("severity") String severity);

    int insertAiClassification(EventAiClassificationVO classification);

    int insertDuplicateGroup(EventDuplicateGroupVO group);

    int incrementDuplicateGroupCount(@Param("duplicateGroupId") Long duplicateGroupId,
                                     @Param("lastDetectedAt") LocalDateTime lastDetectedAt);

    int updateEventDuplicate(@Param("eventId") Long eventId,
                             @Param("isDuplicate") String isDuplicate,
                             @Param("duplicateGroupId") Long duplicateGroupId);

    List<EventLogVO> selectRecentEventsForNms(@Param("cameraId") Long cameraId,
                                                @Param("eventTypeCode") String eventTypeCode,
                                                @Param("from") LocalDateTime from,
                                                @Param("to") LocalDateTime to);

    int countEventsInLastHour(@Param("cameraId") Long cameraId,
                              @Param("eventTypeCode") String eventTypeCode,
                              @Param("since") LocalDateTime since);

    List<Long> selectUnclassifiedEventIds(@Param("limit") int limit);

    List<Long> selectEventIdsWithoutDuplicateGroup(@Param("since") LocalDateTime since,
                                                   @Param("limit") int limit);

    /** 3단계 → 4단계 심각도 한글 정규화 (일회성 마이그레이션) */
    int migrateEventLogSeverity();

    int migrateAiClassificationSeverity();
}
