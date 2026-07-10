/** [김도희] 페이지네이션 응답 래퍼 (events, totalCount, totalPages, currentPage, pageSize) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class EventLogPageVO {
    private List<EventLogListDto> events;
    private int totalCount;
    private int totalPages;
    private int currentPage;
    private int pageSize;
}
