package com.study.smarteyecctvintellij.map.vo;

import lombok.Data;

@Data
public class MapPlacementVO {
    private Long mpId;
    private Long mfId;
    private Long cId;
    private Float mpX;          // 도면 내 X 위치 (0~100%)
    private Float mpY;          // 도면 내 Y 위치 (0~100%)
    private Float mpRotation;   // 카메라 아이콘 회전각 (0~360)
}
