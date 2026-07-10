package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;

@Data
public class FallDetectStartVO {
    private Long   cameraId;
    private String rtspUrl;
    private String location;  // 알림 메시지에 포함될 카메라 위치
}
