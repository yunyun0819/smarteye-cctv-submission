package com.study.smarteyecctvintellij.notification.vo;

import lombok.Builder;
import lombok.Data;

import java.util.Map;
import java.util.Map.Entry;

@Data
@Builder
public class NotificationDto {
    private Long id;
    private String type;        // intrusion | vehicle | fire | system | abnormal | person
    private String title;
    private String message;
    private String thumbnail;   // 이미지 URL (nullable)
    private Long cameraId;
    private String cameraName;   // 상세 모달용 - 예: "CAM-03" (카메라 삭제/미상 시 null)
    private String locationName; // 상세 모달용 - 예: "3층 복도"
    private Double confidence;   // 상세 모달용 - AI 감지 신뢰도 (0.0~1.0, 프론트에서 %로 변환)
    private boolean isRead;
    private String aiSummary;   // AI 분류 사유 (예: "동일 유형 반복 발생")
    private int duplicateCount; // 동일 카메라·동일 유형 재감지 발생 횟수 (기본 1)
    private String createdAt;   // ISO-8601

    private static final Map<String, String> TYPE_MAP = Map.ofEntries(
            Map.entry("INTRUSION_DETECTED",    "intrusion"),
            Map.entry("VEHICLE_DETECTED",      "vehicle"),
            Map.entry("FIRE_DETECTED",         "fire"),
            Map.entry("SYSTEM_ALERT",          "system"),
            Map.entry("ABNORMAL_BEHAVIOR",     "abnormal"),
            Map.entry("PERSON_DETECTED",       "person"),
            Map.entry("FALL_DETECTED",         "fall"),
            Map.entry("SEIZURE_DETECTED",      "seizure"),
            Map.entry("PROLONGED_FALL",        "prolonged_fall"),
            Map.entry("UNCONSCIOUS_SUSPECTED", "unconscious"),
            Map.entry("NEW_QNA_INQUIRY",       "qna"),
            Map.entry("SEVERITY_ALERT",        "severity_alert"),
            Map.entry("BLACKLIST_PERSON_ALERT", "blacklist_person"),
            Map.entry("BLACKLIST_ALERT",        "blacklist_vehicle")
    );

    public static NotificationDto from(NotificationVO vo) {
        return NotificationDto.builder()
                .id(vo.getNotificationId())
                .type(TYPE_MAP.getOrDefault(vo.getNotificationType(), "system"))
                .title(vo.getTitle())
                .message(vo.getMessage())
                .thumbnail(vo.getImageUrl())      // 이미지 URL (없으면 null → 프론트 fallback 아이콘)
                .cameraId(vo.getCameraId())       // eventId 아닌 cameraId로 매핑
                .cameraName(vo.getCameraName())
                .locationName(vo.getLocationName())
                .confidence(vo.getConfidence())
                .isRead(vo.isRead())
                .aiSummary(vo.getAiSummary())
                .duplicateCount(vo.getDuplicateCount() > 0 ? vo.getDuplicateCount() : 1)
                .createdAt(vo.getCreatedAt() != null ? vo.getCreatedAt().toString() : null)
                .build();
    }
}
