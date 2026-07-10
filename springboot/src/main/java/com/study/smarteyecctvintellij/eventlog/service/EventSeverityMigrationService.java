/**
 * [김도희] 구버전 3단계 심각도 → 4단계 한글 정규화 일회성 마이그레이션
 */
package com.study.smarteyecctvintellij.eventlog.service;

import com.study.smarteyecctvintellij.eventlog.mapper.EventLogMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class EventSeverityMigrationService {

    private final EventLogMapper eventLogMapper;

    @Transactional
    public MigrationResult migrate() {
        int eventLogRows = eventLogMapper.migrateEventLogSeverity();
        int classificationRows = eventLogMapper.migrateAiClassificationSeverity();
        log.info("심각도 마이그레이션 완료 - event_log: {}건, ai_classification: {}건",
                eventLogRows, classificationRows);
        return new MigrationResult(eventLogRows, classificationRows);
    }

    public record MigrationResult(int eventLogUpdated, int aiClassificationUpdated) {
        public int totalUpdated() {
            return eventLogUpdated + aiClassificationUpdated;
        }
    }
}
