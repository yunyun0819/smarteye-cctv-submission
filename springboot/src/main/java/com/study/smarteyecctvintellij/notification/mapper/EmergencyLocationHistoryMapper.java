package com.study.smarteyecctvintellij.notification.mapper;

import com.study.smarteyecctvintellij.notification.vo.EmergencyLocationHistoryVO;
import org.apache.ibatis.annotations.Mapper;

import java.util.List;

@Mapper
public interface EmergencyLocationHistoryMapper {

    // 위치 이력 저장
    int insertHistory(EmergencyLocationHistoryVO vo);

    // 사건별 전체 이력 조회 (감지 시각 오름차순)
    List<EmergencyLocationHistoryVO> selectByCaseId(Long caseId);
}
