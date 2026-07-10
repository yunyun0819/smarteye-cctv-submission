package com.study.smarteyecctvintellij.camera.vo;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.Data;
import lombok.extern.slf4j.Slf4j;

import java.util.List;

/**
 * camera_ai.ca_config JSON 컬럼 파싱용 VO.
 * ca_number=1(입출차): mode="pairing"(pairCameraId, direction) 또는 mode="single"(line 2점).
 * ca_number=4(불법주차): zone(폴리곤 좌표 목록), thresholdSeconds.
 */
@Slf4j
@Data
public class CaConfigVO {

    // 사용자가 SQL을 직접 실행해 ca_config를 넣는 경우도 있으므로 알 수 없는 필드는 무시하고 관대하게 파싱
    private static final ObjectMapper MAPPER = new ObjectMapper()
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);

    private String mode;            // "pairing" | "single"
    private Long pairCameraId;      // mode=pairing일 때 짝이 되는 카메라 ID
    private String direction;       // mode=pairing일 때 이 카메라의 역할: "entrance" | "exit"
    private List<Point> line;       // mode=single일 때 가상선 2점 (상대좌표 0~100)
    private List<Point> zone;       // 불법주차 주차구역 폴리곤 (상대좌표 0~100)
    private Integer thresholdSeconds; // 불법주차 판정 대기시간(초)

    @Data
    public static class Point {
        private Double x;
        private Double y;
    }

    /** ca_config 원본 문자열을 파싱. null/빈 값/파싱 실패 시 빈 설정(all null) 객체 반환 */
    public static CaConfigVO parse(String json) {
        if (json == null || json.isBlank()) return new CaConfigVO();
        try {
            return MAPPER.readValue(json, CaConfigVO.class);
        } catch (Exception e) {
            log.warn("[CaConfig] ca_config JSON 파싱 실패: {}", e.getMessage());
            return new CaConfigVO();
        }
    }
}
