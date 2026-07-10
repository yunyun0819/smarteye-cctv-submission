/**
 * [김도희] 이벤트 로그 서비스 구현체
 * DB 조회 결과를 프론트 형식(EventLogListDto)으로 변환, CSV 생성, export 이력 저장
 */
package com.study.smarteyecctvintellij.eventlog.service;

import com.study.smarteyecctvintellij.eventlog.mapper.EventLogMapper;
import com.study.smarteyecctvintellij.eventlog.util.EventSeverityUtil;
import com.study.smarteyecctvintellij.eventlog.vo.EventExportHistoryVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogDetailVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogFilterVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogListDto;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogPageVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogStatsVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogVO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class EventLogServiceImpl implements EventLogService {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd");

    private static final Map<String, String> TYPE_COLORS = Map.of(
            "person", "#00d4ff",
            "vehicle", "#10b981",
            "alert", "#ef4444",
            "shield", "#f59e0b"
    );

    /** API 코드·한글 라벨 → 화면 표시용 한글 (구버전 info/정보 → 정상) */
    private static final Map<String, String> SEVERITY_LABELS = Map.of(
            "normal", "정상",
            "caution", "주의",
            "warning", "경고",
            "danger", "위험",
            "정상", "정상",
            "주의", "주의",
            "경고", "경고",
            "위험", "위험",
            "info", "정상",
            "정보", "정상"
    );

    private final EventLogMapper eventLogMapper;

    @Override
    public EventLogPageVO getEventList(EventLogFilterVO filter, int page, int size) {
        int offset = page * size;
        List<EventLogVO> rows = eventLogMapper.selectEventList(filter, offset, size);
        int totalCount = eventLogMapper.countEvents(filter);
        return buildPage(rows, totalCount, page, size);
    }

    @Override
    public EventLogDetailVO getEventDetail(Long eventId) {
        EventLogDetailVO detail = eventLogMapper.selectEventDetail(eventId);
        if (detail != null) {
            // severity는 API 코드, severityLabel은 화면용 한글
            detail.setSeverityLabel(SEVERITY_LABELS.getOrDefault(detail.getSeverity(), detail.getSeverity()));
        }
        return detail;
    }

    @Override
    public EventLogStatsVO getEventStats(EventLogFilterVO filter) {
        EventLogStatsVO stats = eventLogMapper.selectEventStats(filter);
        if (stats == null) {
            stats = new EventLogStatsVO();
        }
        return stats;
    }

    @Override
    public byte[] exportEventsCsv(EventLogFilterVO filter, Long userId) {
        List<EventLogVO> rows = eventLogMapper.selectEventListForExport(filter);
        StringBuilder csv = new StringBuilder();
        csv.append("eventId,type,severity,title,location,source,detectedAt,status\n");
        for (EventLogVO row : rows) {
            csv.append(row.getEventId()).append(',')
                    .append(escapeCsv(row.getEventTypeCode())).append(',')
                    .append(escapeCsv(normalizeSeverity(row.getSeverity()))).append(',')
                    .append(escapeCsv(row.getEventTitle())).append(',')
                    .append(escapeCsv(row.getLocationName())).append(',')
                    .append(escapeCsv(row.getSourceName())).append(',')
                    .append(row.getDetectedAt() != null ? row.getDetectedAt() : "").append(',')
                    .append(escapeCsv(row.getStatus())).append('\n');
        }

        String fileName = "event_log_" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss")) + ".csv";
        EventExportHistoryVO history = new EventExportHistoryVO();
        history.setUserId(userId);
        history.setFileName(fileName);
        history.setFilterCondition(buildFilterSummary(filter));
        history.setExportedCount(rows.size());
        history.setExportedAt(LocalDateTime.now());
        eventLogMapper.insertExportHistory(history);

        byte[] bom = new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};
        byte[] body = csv.toString().getBytes(StandardCharsets.UTF_8);
        byte[] result = new byte[bom.length + body.length];
        System.arraycopy(bom, 0, result, 0, bom.length);
        System.arraycopy(body, 0, result, bom.length, body.length);
        return result;
    }

    @Override
    public List<EventExportHistoryVO> getExportHistory(Long userId) {
        return eventLogMapper.selectExportHistoryByUserId(userId, 50);
    }

    @Override
    public boolean updateEventStatus(Long eventId, String status) {
        return eventLogMapper.updateEventStatus(eventId, status) > 0;
    }

    private EventLogPageVO buildPage(List<EventLogVO> rows, int totalCount, int page, int size) {
        List<EventLogListDto> events = rows.stream().map(this::toListDto).collect(Collectors.toList());
        int totalPages = size > 0 ? (int) Math.ceil((double) totalCount / size) : 0;
        return new EventLogPageVO(events, totalCount, totalPages, page, size);
    }

    private EventLogListDto toListDto(EventLogVO vo) {
        String type = vo.getEventTypeCode() != null ? vo.getEventTypeCode() : "alert";
        String cameraName = vo.getSourceName() != null ? vo.getSourceName() : vo.getLocationName();
        return EventLogListDto.builder()
                .id(vo.getEventId())
                .type(type)
                .color(TYPE_COLORS.getOrDefault(type, "#ef4444"))
                .label(vo.getEventTitle())
                .camera(cameraName)
                .cameraId(vo.getCameraId())
                .time(vo.getDetectedAt() != null ? vo.getDetectedAt().format(TIME_FMT) : "")
                .date(vo.getDetectedAt() != null ? vo.getDetectedAt().format(DATE_FMT) : "")
                .severity(normalizeSeverity(vo.getSeverity()))
                .status(vo.getStatus() != null ? vo.getStatus() : "미처리")
                .build();
    }

    /** DB el_severity → 프론트 필터/목록용 API 코드로 정규화 */
    private String normalizeSeverity(String severity) {
        return EventSeverityUtil.toApiCode(severity);
    }

    private String escapeCsv(String value) {
        if (value == null) return "";
        if (value.contains(",") || value.contains("\"") || value.contains("\n")) {
            return "\"" + value.replace("\"", "\"\"") + "\"";
        }
        return value;
    }

    private String buildFilterSummary(EventLogFilterVO filter) {
        if (filter == null) return "{}";
        return String.format("{\"type\":\"%s\",\"severity\":\"%s\",\"cameraId\":%s}",
                filter.getType() != null ? filter.getType() : "all",
                filter.getSeverity() != null ? filter.getSeverity() : "all",
                filter.getCameraId() != null ? filter.getCameraId() : "null");
    }
}
