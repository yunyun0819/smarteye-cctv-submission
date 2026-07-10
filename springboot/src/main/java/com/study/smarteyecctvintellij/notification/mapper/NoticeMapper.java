package com.study.smarteyecctvintellij.notification.mapper;

import com.study.smarteyecctvintellij.notification.vo.NoticeBoardVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface NoticeMapper {

    // 공지 목록 (게시된 것만, 전체 사용자 공개) - 상단 고정 우선, 최신순
    List<NoticeBoardVO> selectNotices();

    // 내게 온 메세지 목록 (전체 대상 + 나에게 개인 지정 + 내 소속 회사에 지정된 것, 게시된 것만) - 최신순
    List<NoticeBoardVO> selectMessagesForUser(@Param("userId") Long userId, @Param("userEmail") String userEmail);

    // 계정 이메일 변경 시 나에게 개인 지정된 메세지의 수신 이메일 마이그레이션 (메세지가 이메일 기준으로 연결되므로)
    int updateRecipientEmail(@Param("oldEmail") String oldEmail, @Param("newEmail") String newEmail);
}
