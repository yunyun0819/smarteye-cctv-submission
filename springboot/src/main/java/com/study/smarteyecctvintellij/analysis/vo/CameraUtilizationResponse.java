/** GET /api/analysis/utilization 응답 — Reports.jsx "카메라별 활용 현황" 테이블이 기대하는 필드 형태 */
package com.study.smarteyecctvintellij.analysis.vo;

import lombok.Data;

@Data
public class CameraUtilizationResponse {
    private String name;
    private int detections;
    private double uptime;
    private int alerts;
}
