package com.study.smarteyecctvintellij.camera.vo;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

import java.util.List;

@Data
public class CameraRegisterRequest {
    private String name;
    private String rtsp;
    private String location;
    private String status;
    private Integer storageTime;

    @JsonProperty("security_level")
    private Integer securityLevel;

    @JsonProperty("u_account_type")
    private String uAccountType;

    private List<CameraAiVO> cameraAi;
}
