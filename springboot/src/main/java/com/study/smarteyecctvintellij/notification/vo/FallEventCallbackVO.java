package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;

@Data
public class FallEventCallbackVO {
    private Long   cameraId;
    private double confidence;  // YOLOv8-Pose 감지 신뢰도 (0.0 ~ 1.0)
    private String eventType;   // FALL_DETECTED / SEIZURE_DETECTED / PROLONGED_FALL / UNCONSCIOUS_SUSPECTED
    private Long   trackId;     // BoT-SORT ReID 트래킹 ID (카메라 내 인물 식별자)
}
