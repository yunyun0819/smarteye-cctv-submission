/**
 * [김도희] 이벤트 로그 서비스 인터페이스
 * 목록 조회, 상세, 통계, CSV보내기, 처리 상태 변경 계약 정의
 */
package com.study.smarteyecctvintellij.eventlog.service;

import com.study.smarteyecctvintellij.eventlog.vo.EventExportHistoryVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogDetailVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogFilterVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogPageVO;
import com.study.smarteyecctvintellij.eventlog.vo.EventLogStatsVO;

import java.util.List;

public interface EventLogService {

    EventLogPageVO getEventList(EventLogFilterVO filter, int page, int size);

    EventLogDetailVO getEventDetail(Long eventId);

    EventLogStatsVO getEventStats(EventLogFilterVO filter);

    byte[] exportEventsCsv(EventLogFilterVO filter, Long userId);

    List<EventExportHistoryVO> getExportHistory(Long userId);

    boolean updateEventStatus(Long eventId, String status);
}
