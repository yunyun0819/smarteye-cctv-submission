package com.study.smarteyecctvintellij.map.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class MapFloorVO {
    private Long mfId;
    private String uId;
    private String mfName;
    private Integer mfOrder;
    private String mfImagePath;   // base64 문자열 저장 (DB: MEDIUMTEXT)
    private LocalDateTime mfCreatedAt;
    private LocalDateTime mfUpdatedAt;
}
