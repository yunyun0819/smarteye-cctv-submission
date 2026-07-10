package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.notification.mapper.NoticeMapper;
import com.study.smarteyecctvintellij.notification.mapper.NotificationMapper;
import com.study.smarteyecctvintellij.notification.vo.NoticeBoardVO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * 공지/메세지 조회 서비스 - 일반 사용자 전용 (마이페이지 "공지/메세지" 화면)
 * 작성·게시·수정·삭제는 admin 패키지(AdminServiceImpl, notice 테이블)에서 이미 처리하므로 여기서는 조회만 담당한다.
 */
@Service
@RequiredArgsConstructor
public class NoticeService {

    private final NoticeMapper noticeMapper;
    private final NotificationMapper notificationMapper;

    public List<NoticeBoardVO> getNotices() {
        return noticeMapper.selectNotices();
    }

    public List<NoticeBoardVO> getMessages(Long userId) {
        String email = notificationMapper.selectUserProfile(userId).getEmail();
        return noticeMapper.selectMessagesForUser(userId, email);
    }
}
