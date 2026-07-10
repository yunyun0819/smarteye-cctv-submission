package com.study.smarteyecctvintellij.camera.vo;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

@Data
public class CameraAiVO {
    private Integer caId;
    private Long cId;

    @JsonProperty("ca_type")
    private Integer caType;

    @JsonProperty("ca_number")
    private Integer caNumber;

    @JsonProperty("is_active")
    private Boolean isActive;

    @JsonProperty("ca_sensitivity")
    private Integer caSensitivity;

    // 옵션별 부가 설정 원본 JSON 문자열 (페어링 카메라ID/가상선 좌표/폴리곤/임계시간 등).
    // 파싱은 CaConfigVO.parse()로 필요할 때 수행한다.
    @JsonProperty("ca_config")
    private String caConfig;
}
