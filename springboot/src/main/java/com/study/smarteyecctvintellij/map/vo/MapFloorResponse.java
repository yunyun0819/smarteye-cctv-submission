package com.study.smarteyecctvintellij.map.vo;

import lombok.Data;

@Data
public class MapFloorResponse {
    private Long id;
    private String name;
    private Integer order;
    private String imageDataUrl;  // 프론트 mock과 동일한 필드명
}
