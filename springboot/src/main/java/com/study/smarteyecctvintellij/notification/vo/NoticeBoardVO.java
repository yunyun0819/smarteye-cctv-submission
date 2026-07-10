package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class NoticeBoardVO {
    private Integer noId;
    private String type;        // 공지 | 메세지
    private String title;
    private String content;
    private boolean top;        // 상단 고정 (공지 전용)
    private LocalDateTime registeredAt; // no_reg - 작성일시
    private LocalDateTime publishedAt;  // no_upreg - 게시일시
    private LocalDateTime editedAt;     // no_editreg - 게시 후 수정일시
}
