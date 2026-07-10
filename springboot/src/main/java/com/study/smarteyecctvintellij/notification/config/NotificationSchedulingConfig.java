package com.study.smarteyecctvintellij.notification.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * EventSeverityNotificationService의 @Scheduled 폴링을 활성화하기 위한 설정.
 * 메인 애플리케이션 클래스를 건드리지 않도록 notification 패키지 내에 둔다.
 */
@Configuration
@EnableScheduling
public class NotificationSchedulingConfig {
}
