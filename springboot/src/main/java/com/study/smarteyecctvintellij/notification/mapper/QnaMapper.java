package com.study.smarteyecctvintellij.notification.mapper;

import com.study.smarteyecctvintellij.notification.vo.QnaInquiryVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface QnaMapper {

    // 1:1 문의 등록
    int insertInquiry(QnaInquiryVO vo);

    // 내 문의 목록 (최신순)
    List<QnaInquiryVO> selectByUserEmail(String userEmail);

    // 문의 단건 조회
    QnaInquiryVO selectById(Integer qaId);

    // 계정 이메일 변경 시 기존 문의의 소유 이메일 마이그레이션 (문의가 이메일 기준으로 연결되므로)
    int updateUserEmail(@Param("oldEmail") String oldEmail, @Param("newEmail") String newEmail);
}
