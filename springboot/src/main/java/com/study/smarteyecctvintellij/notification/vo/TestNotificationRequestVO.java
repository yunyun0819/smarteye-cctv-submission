package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;

import java.util.List;

@Data
public class TestNotificationRequestVO {
    private List<Item> items;
    private List<String> channels; // 웹/이메일/SMS/Push 중 선택된 발송 채널 라벨 (실제 발송 연동 전이므로 알림 메시지 기록용)

    @Data
    public static class Item {
        private String type;
        private String label;
    }
}
