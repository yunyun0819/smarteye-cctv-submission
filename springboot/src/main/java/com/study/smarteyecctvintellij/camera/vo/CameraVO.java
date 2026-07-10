package com.study.smarteyecctvintellij.camera.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class CameraVO {
    private Long cId;
    private String uId;
    private String uAccountType;
    private String rtsp;
    private String cName;
    private String cLocation;
    private Integer cSecurityLevel;
    private String cStatus;
    private LocalDateTime cRegisteredAt;
    private LocalDateTime cDeletedAt;
}
