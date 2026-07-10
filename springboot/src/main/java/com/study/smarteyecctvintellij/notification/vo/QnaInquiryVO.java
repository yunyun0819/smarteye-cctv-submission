package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class QnaInquiryVO {
    private Integer qaId;
    private String userEmail;
    private String title;
    private String category;
    private String inquiry;
    private LocalDateTime questionRegisteredAt;
    private String result;   // null=답변대기, ANSWERED=답변완료, REJECTED=반려
    private String answer;
    private LocalDateTime answerRegisteredAt;
}
