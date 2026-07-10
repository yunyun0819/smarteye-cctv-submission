package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;
import java.time.LocalDateTime;

@Data
public class NotificationVO {
    private Long notificationId;
    private Long userId;
    private String title;
    private String message;
    private String notificationType;
    private boolean isRead;
    private Long eventId;
    private Long cameraId;
    private String imageUrl;
    private String priority;
    private Double confidence;
    private String aiSummary;
    private int duplicateCount;
    private String cameraName;   // 알림 상세 모달용 - camera 테이블 조회 결과 (DB 컬럼 아님, insert 대상 아님)
    private String locationName; // 알림 상세 모달용 - camera 테이블 조회 결과 (DB 컬럼 아님, insert 대상 아님)
    private LocalDateTime createdAt;
}
