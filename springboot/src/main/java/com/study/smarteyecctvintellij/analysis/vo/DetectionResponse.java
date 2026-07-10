/** GET /api/analysis/detections 응답 — AIAnalysis.jsx/Dashboard.jsx/MyPage.jsx(평균 정확도)가 기대하는 필드 형태 */
package com.study.smarteyecctvintellij.analysis.vo;

import lombok.Data;

@Data
public class DetectionResponse {
    private Long id;
    private String type;
    private String camera;
    private Long cameraId;
    private double confidence;
    private String detail;
    private String time;
}
