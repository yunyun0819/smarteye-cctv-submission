/** [김도희] KPI 통계 VO (정상/주의/경고/위험 건수, 전체 건수) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.Data;

@Data
public class EventLogStatsVO {
    /** 위험 점수 0~25 (구버전 info/정보 포함) */
    private int normalCount;
    /** 위험 점수 26~50 */
    private int cautionCount;
    /** 위험 점수 51~75 */
    private int warningCount;
    /** 위험 점수 76~100 */
    private int dangerCount;
    /** 현재 필터 조건의 전체 건수 */
    private int totalCount;
}
