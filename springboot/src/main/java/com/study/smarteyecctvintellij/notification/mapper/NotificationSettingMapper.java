package com.study.smarteyecctvintellij.notification.mapper;

import com.study.smarteyecctvintellij.notification.vo.NotificationSettingVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface NotificationSettingMapper {

    // 유저의 전체 알림 설정 조회
    List<NotificationSettingVO> selectSettingsByUserId(Long userId);

    // 특정 알림 타입 설정 조회
    NotificationSettingVO selectSettingByUserIdAndType(NotificationSettingVO vo);

    // 알림 설정 초기 등록
    int insertSetting(NotificationSettingVO vo);

    // 알림 설정 토글 (is_enabled 반전)
    int updateToggle(NotificationSettingVO vo);

    // 알림 설정을 명시된 값으로 설정
    int updateEnabled(NotificationSettingVO vo);

    // 카메라 소유자 중 해당 알림 타입이 꺼져있지 않은 userId 목록 (0~1건, 설정 row 없으면 기본 ON)
    List<Long> selectEnabledCameraOwnerIds(@Param("cameraId") Long cameraId, @Param("notificationType") String notificationType);

    // 관리자 계정 중 해당 알림 타입이 꺼져있지 않은 userId 목록 (설정 row 없으면 기본 ON으로 간주)
    List<Long> selectEnabledAdminUserIdsByType(String notificationType);

    // 타입 키에 값을 인코딩한 설정(예: AI_CONF_THRESHOLD_80)의 현재 타입 키 조회
    String selectTypeByPrefix(@Param("userId") Long userId, @Param("prefix") String prefix);

    // 타입 키 접두어에 해당하는 설정 행 일괄 삭제 (값 교체 시 기존 행 제거용)
    int deleteByTypePrefix(@Param("userId") Long userId, @Param("prefix") String prefix);
}
