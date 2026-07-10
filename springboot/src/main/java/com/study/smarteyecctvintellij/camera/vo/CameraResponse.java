package com.study.smarteyecctvintellij.camera.vo;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

import java.util.List;

@Data
public class CameraResponse {
    private Long id;
    private String name;
    private String location;
    private String rtsp;
    private String status;
    private String cameraType;
    private String registeredAt;
    private Integer storageTime;
    private List<CameraAiVO> cameraAi;

    @JsonProperty("security_level")
    private Integer securityLevel;

    // 실시간 AI 결과 — 이번 단계에서는 기본값
    private Integer persons = 0;
    private String plate = null;
    private Boolean alert = false;
    private String color = "#00d4ff";
}
