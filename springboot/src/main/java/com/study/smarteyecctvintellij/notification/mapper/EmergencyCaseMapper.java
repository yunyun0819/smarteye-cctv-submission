package com.study.smarteyecctvintellij.notification.mapper;

import com.study.smarteyecctvintellij.notification.vo.EmergencyCaseVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface EmergencyCaseMapper {

    // 응급 사건 저장 (최초 이벤트 발생 시)
    int insertEmergencyCase(EmergencyCaseVO vo);

    // 사건 단건 조회
    EmergencyCaseVO selectByCaseId(Long caseId);

    // 사용자의 전체 사건 목록 (최신순)
    List<EmergencyCaseVO> selectByUserId(Long userId);

    // 사용자의 가장 최근 진행 중(ACTIVE) 사건 - 최근 N분 내 생성분만 (동일 사건 이어붙이기 판단용)
    // ec_created_at이 DB NOW()로 기록되므로 시간 비교도 DB 클록 기준으로 수행 (JVM-DB 타임존 불일치 대비)
    EmergencyCaseVO selectLatestActiveByUserWithin(@Param("userId") Long userId, @Param("windowMinutes") int windowMinutes);

    // 사용자의 가장 최근 진행 중(ACTIVE) 사건 (알림 상세 모달 fallback 조회용)
    EmergencyCaseVO selectLatestActiveByUserId(Long userId);

    // 알림 ID로 연결된 사건 조회 (알림 상세 모달용 - 사건 최초 알림에만 연결이 있음)
    EmergencyCaseVO selectByNotificationId(Long notificationId);

    // 사건 상태를 RESOLVED로 변경 (본인 소유 사건만)
    int updateStatusResolved(@Param("caseId") Long caseId, @Param("userId") Long userId);
}
