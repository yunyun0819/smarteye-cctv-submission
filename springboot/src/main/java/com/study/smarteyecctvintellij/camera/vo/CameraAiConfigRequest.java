/** PATCH /api/cameras/{id}/ai-config 요청 body — 옵션별 부가 설정(ca_config) 저장 */
package com.study.smarteyecctvintellij.camera.vo;

import lombok.Data;

import java.util.Map;

@Data
public class CameraAiConfigRequest {
    private Integer caType;
    private Integer caNumber;
    private Map<String, Object> config; // CaConfigVO 필드와 동일한 키(mode, pairCameraId, direction, line, zone, thresholdSeconds)
}
