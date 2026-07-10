package com.study.smarteyecctvintellij.map.vo;

import lombok.Data;

@Data
public class MapFloorRequest {
    private String name;
    private String imageDataUrl;  // 프론트에서 전달하는 base64 이미지 문자열
}
