/** GET /api/analysis/persons 응답 — Reports.jsx/AIAnalysis.jsx 시간별 인원 추이 차트가 기대하는 필드 형태 */
package com.study.smarteyecctvintellij.analysis.vo;

import lombok.Data;

@Data
public class PersonHourlyResponse {
    private String time;
    private int value;
}
