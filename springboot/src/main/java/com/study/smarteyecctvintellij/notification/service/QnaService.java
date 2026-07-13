package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.notification.constant.NotificationType;
import com.study.smarteyecctvintellij.notification.mapper.NotificationMapper;
import com.study.smarteyecctvintellij.notification.mapper.NotificationSettingMapper;
import com.study.smarteyecctvintellij.notification.mapper.QnaMapper;
import com.study.smarteyecctvintellij.notification.vo.NotificationDto;
import com.study.smarteyecctvintellij.notification.vo.NotificationVO;
import com.study.smarteyecctvintellij.notification.vo.QnaInquiryVO;
import com.study.smarteyecctvintellij.notification.vo.UserProfileVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 1:1 문의(Q&A) 서비스 - 일반 사용자(u_is_admin=0) 전용: 문의 등록·내 문의 조회
 * 관리자용 전체 조회·답변 등록은 admin 패키지(AdminServiceImpl)에 이미 구현되어 있다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class QnaService {

    private final QnaMapper qnaMapper;
    private final NotificationMapper notificationMapper;
    private final NotificationSettingMapper notificationSettingMapper;
    private final SseNotificationService sseNotificationService;

    public QnaInquiryVO createInquiry(Long userId, String title, String category, String inquiry) {
        UserProfileVO requester = notificationMapper.selectUserProfile(userId);

        QnaInquiryVO vo = new QnaInquiryVO();
        vo.setUserEmail(requester.getEmail());
        vo.setTitle(title);
        vo.setCategory(category);
        vo.setInquiry(inquiry);
        qnaMapper.insertInquiry(vo);
        QnaInquiryVO saved = qnaMapper.selectById(vo.getQaId());

        notifyAdminsOfNewInquiry(requester, saved);

        return saved;
    }

    /**
     * 신규 1:1 문의 등록을 관리자에게 알림 - DB 저장 + SSE 실시간 푸시
     * NEW_QNA_INQUIRY 설정을 끈 관리자는 제외 (설정 row 없으면 기본 ON, NotificationSettingService와 동일 규칙)
     */
    private void notifyAdminsOfNewInquiry(UserProfileVO requester, QnaInquiryVO inquiry) {
        List<Long> adminUserIds = notificationSettingMapper.selectEnabledAdminUserIdsByType(NotificationType.NEW_QNA_INQUIRY.name());
        if (adminUserIds.isEmpty()) {
            return;
        }

        // 이메일 대신 이름(+회사) 표기 - "개인" 계정은 회사명이 의미 없는 placeholder라 생략
        String company = requester.getCompany();
        String requesterLabel = (company != null && !company.isBlank() && !company.equals("개인"))
                ? String.format("%s · %s", requester.getNickname(), company)
                : requester.getNickname();

        for (Long adminUserId : adminUserIds) {
            NotificationVO notification = new NotificationVO();
            notification.setUserId(adminUserId);
            notification.setNotificationType(NotificationType.NEW_QNA_INQUIRY.name());
            notification.setTitle("새로운 1:1 문의가 등록되었습니다");
            notification.setMessage(String.format("[%s] %s (%s)", inquiry.getCategory(), inquiry.getTitle(), requesterLabel));
            notification.setRead(false);
            notification.setCreatedAt(LocalDateTime.now());

            boolean saved = notificationMapper.insertNotification(notification) > 0;
            if (saved) {
                sseNotificationService.sendToUser(adminUserId, NotificationDto.from(notification));
            }
        }
        log.info("신규 QnA 문의 알림 전송 완료 - qaId: {}, 관리자 {}명", inquiry.getQaId(), adminUserIds.size());
    }

    public List<QnaInquiryVO> getMyInquiries(Long userId) {
        String email = notificationMapper.selectUserProfile(userId).getEmail();
        return qnaMapper.selectByUserEmail(email);
    }
}
