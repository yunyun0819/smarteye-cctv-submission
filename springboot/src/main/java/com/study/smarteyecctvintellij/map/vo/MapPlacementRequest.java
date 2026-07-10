package com.study.smarteyecctvintellij.map.vo;

import lombok.Data;

import java.util.List;

@Data
public class MapPlacementRequest {
    private List<PlacementItem> items;

    @Data
    public static class PlacementItem {
        private Long cameraId;
        private Float x;
        private Float y;
        private Float rotation;
    }
}
