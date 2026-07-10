package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.notification.mapper.NoticeMapper;
import com.study.smarteyecctvintellij.notification.mapper.NotificationMapper;
import com.study.smarteyecctvintellij.notification.mapper.QnaMapper;
import com.study.smarteyecctvintellij.notification.vo.UserProfileVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 마이페이지 계정 정보 서비스
 * 1:1 문의(qna)와 개인 지정 메세지(notice)는 사용자와 이메일 기준으로 연결되어 있어,
 * 이메일 변경 시 함께 이관하지 않으면 기존 문의·메세지가 "내 것"에서 사라진다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MyPageService {

    private final NotificationMapper notificationMapper;
    private final QnaMapper qnaMapper;
    private final NoticeMapper noticeMapper;

    /**
     * 계정 정보 수정 - 이메일이 바뀌면 이메일 기준으로 연결된 데이터도 새 이메일로 이관
     *
     * @return 변경 전 프로필 (컨트롤러가 교체된 이전 프로필 이미지 파일을 정리하는 데 사용)
     * @throws org.springframework.dao.DuplicateKeyException 이메일 UNIQUE 제약 충돌 시 (컨트롤러에서 안내 처리)
     */
    @Transactional
    public UserProfileVO updateProfile(UserProfileVO request) {
        UserProfileVO current = notificationMapper.selectUserProfile(request.getUserId());
        String oldEmail = current != null ? current.getEmail() : null;

        notificationMapper.updateUserProfile(request);

        String newEmail = request.getEmail();
        if (oldEmail != null && newEmail != null && !oldEmail.equals(newEmail)) {
            int inquiries = qnaMapper.updateUserEmail(oldEmail, newEmail);
            int messages = noticeMapper.updateRecipientEmail(oldEmail, newEmail);
            log.info("이메일 변경에 따른 연결 데이터 이관 - userId: {}, 문의 {}건, 메세지 {}건",
                    request.getUserId(), inquiries, messages);
        }
        return current;
    }
}
