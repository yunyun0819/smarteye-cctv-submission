package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;
import java.time.LocalDateTime;

@Data
public class NotificationSettingVO {
    private Long settingId;
    private Long userId;
    private String notificationType;
    private boolean isEnabled;
    private LocalDateTime createdAt;
    private String label; // 알림 타입 표시명 (NotificationType 카탈로그 기준, DB 컬럼 아님)
}
