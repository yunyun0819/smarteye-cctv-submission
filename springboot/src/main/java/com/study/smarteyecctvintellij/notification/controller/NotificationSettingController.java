package com.study.smarteyecctvintellij.notification.controller;

import com.study.smarteyecctvintellij.common.vo.DataVO;
import com.study.smarteyecctvintellij.notification.service.NotificationSettingService;
import com.study.smarteyecctvintellij.notification.vo.NotificationSettingVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/notifications/settings")
@RequiredArgsConstructor
public class NotificationSettingController {

    private final NotificationSettingService notificationSettingService;

    private Long getUserId() {
        String principal = (String) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return Long.parseLong(principal);
    }

    // GET /api/notifications/settings - 전체 알림 설정 조회
    @GetMapping
    public ResponseEntity<DataVO> getSettings() {
        Long userId = getUserId();
        List<NotificationSettingVO> list = notificationSettingService.getSettings(userId);
        return ResponseEntity.ok(new DataVO(true, "알림 설정 조회 성공", list));
    }

    // PUT /api/notifications/settings/{type} - 특정 알림 타입 토글
    @PutMapping("/{type}")
    public ResponseEntity<DataVO> toggleSetting(@PathVariable String type) {
        Long userId = getUserId();
        boolean result = notificationSettingService.toggle(userId, type);
        if (result) {
            return ResponseEntity.ok(new DataVO(true, "알림 설정 변경 성공", null));
        }
        return ResponseEntity.ok(new DataVO(false, "알림 설정 변경 실패", null));
    }

    // PUT /api/notifications/settings - 여러 알림 타입을 한 번에 명시된 값으로 저장
    @PutMapping
    public ResponseEntity<DataVO> updateSettings(@RequestBody Map<String, Boolean> settings) {
        // JSON 값에 null이 섞이면 boolean 언박싱 NPE로 500이 나므로 저장 전에 걸러낸다 (프론트는 항상 true/false 전송)
        if (settings.containsValue(null)) {
            return ResponseEntity.ok(new DataVO(false, "설정 값은 true 또는 false여야 합니다.", null));
        }
        Long userId = getUserId();
        settings.forEach((type, enabled) -> notificationSettingService.setEnabled(userId, type, enabled));
        return ResponseEntity.ok(new DataVO(true, "알림 설정 저장 성공", null));
    }
}
