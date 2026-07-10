/** GET /api/analysis/vehicles 응답 — Reports.jsx/AIAnalysis.jsx 시간별 차량 입출차 차트가 기대하는 필드 형태 */
package com.study.smarteyecctvintellij.analysis.vo;

import lombok.Data;

@Data
public class VehicleHourlyResponse {
    private String time;
    private int entrance;
    private int exit;
}
