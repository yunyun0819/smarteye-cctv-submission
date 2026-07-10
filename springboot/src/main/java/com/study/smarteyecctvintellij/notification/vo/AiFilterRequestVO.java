package com.study.smarteyecctvintellij.notification.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class AiFilterRequestVO {
    // VEHICLE_DETECTED / INTRUSION_DETECTED / FIRE_DETECTED
    // ABNORMAL_BEHAVIOR / SYSTEM_ALERT / PERSON_DETECTED
    private String eventType;

    // 발생 시각 (0~23)
    private int hour;

    // 최근 1시간 동일 이벤트 발생 횟수 (is_night, is_repeat 는 Python 서버에서 자동 계산)
    private int frequency1h;

    // 카메라 위치 (알림 문장에 포함됨)
    private String location;
}
