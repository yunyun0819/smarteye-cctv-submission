package com.study.smarteyecctvintellij.notification.constant;

import java.util.Arrays;
import java.util.List;

/**
 * 알림 타입 카탈로그 - 알림 설정(토글) 화면에 노출할 전체 타입 목록의 단일 출처.
 * adminOnly=true인 타입은 u_is_admin=1 계정에게만 노출된다.
 */
public enum NotificationType {
    FALL_DETECTED("낙상 감지", false),
    SEIZURE_DETECTED("발작(경련) 감지", false),
    PROLONGED_FALL("장시간 낙상 감지", false),
    UNCONSCIOUS_SUSPECTED("의식불명 의심", false),
    INTRUSION_DETECTED("침입 감지", false),
    FIRE_DETECTED("화재 감지", false),
    VEHICLE_DETECTED("차량 감지", false),
    BLACKLIST_PERSON_ALERT("블랙리스트 인물 감지", false),
    BLACKLIST_ALERT("블랙리스트 차량 감지", false),
    NEW_QNA_INQUIRY("신규 1:1 문의 등록", true),
    SEVERITY_ALERT("이벤트 심각도 알림 (주의/경고/위험)", false);

    private final String label;
    private final boolean adminOnly;

    NotificationType(String label, boolean adminOnly) {
        this.label = label;
        this.adminOnly = adminOnly;
    }

    public String getLabel() {
        return label;
    }

    public boolean isAdminOnly() {
        return adminOnly;
    }

    // 현재 로그인한 계정의 role(관리자 여부)에 맞게 노출해야 할 타입 목록
    public static List<NotificationType> forRole(boolean isAdmin) {
        return Arrays.stream(values())
                .filter(type -> isAdmin || !type.isAdminOnly())
                .toList();
    }
}
