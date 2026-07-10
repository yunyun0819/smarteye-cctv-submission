package com.study.smarteyecctvintellij.notification.controller;

import com.study.smarteyecctvintellij.common.vo.DataVO;
import com.study.smarteyecctvintellij.notification.service.NoticeService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 공지/메세지 조회 API - 일반 계정 전용 (마이페이지 "공지/메세지" 화면)
 * 작성·전체 목록·수정·삭제는 admin 패키지(AdminContoller, /admin/notice)에 이미 구현되어 있어 여기서는 중복하지 않는다.
 */
@RestController
@RequestMapping("/api/notices")
@RequiredArgsConstructor
public class NoticeController {

    private final NoticeService noticeService;

    private Long getUserId() {
        String principal = (String) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return Long.parseLong(principal);
    }

    // GET /api/notices/notice - 공지 목록 (전체 공개)
    @GetMapping("/notice")
    public ResponseEntity<DataVO> getNotices() {
        return ResponseEntity.ok(new DataVO(true, "공지 목록 조회 성공", noticeService.getNotices()));
    }

    // GET /api/notices/message - 내게 온 메세지 목록
    @GetMapping("/message")
    public ResponseEntity<DataVO> getMessages() {
        return ResponseEntity.ok(new DataVO(true, "메세지 목록 조회 성공", noticeService.getMessages(getUserId())));
    }
}
