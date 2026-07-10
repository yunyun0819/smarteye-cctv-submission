package com.study.smarteyecctvintellij.notification.controller;

import com.study.smarteyecctvintellij.common.vo.DataVO;
import com.study.smarteyecctvintellij.notification.service.QnaService;
import com.study.smarteyecctvintellij.notification.vo.QnaCreateRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

/**
 * 1:1 문의(Q&A) API 컨트롤러 - 일반 계정(u_is_admin=0) 전용
 * 문의 등록·내 문의 목록 조회만 담당한다.
 * 관리자용 전체 목록 조회·답변 등록은 admin 패키지(AdminContoller, GET/POST /admin/qna*)에 이미 구현되어 있어 여기서는 중복하지 않는다.
 */
@RestController
@RequestMapping("/api/qna")
@RequiredArgsConstructor
public class QnaController {

    private final QnaService qnaService;

    // 프론트(QnaModal.jsx)에서도 같은 길이로 안내하지만, API 직접 호출로 우회 가능하므로 서버에서도 재검증한다.
    private static final int MAX_TITLE_LENGTH = 100;
    private static final int MAX_INQUIRY_LENGTH = 2000;

    // 프론트(QnaModal.jsx CATEGORIES)와 동일한 목록 - 임의 값이 DB·관리자 알림 메시지에 그대로 들어가는 것을 막는다
    private static final java.util.Set<String> ALLOWED_CATEGORIES =
            java.util.Set.of("카메라/네트워크", "결제/요금제", "계정/보안", "기타");
    private static final String DEFAULT_CATEGORY = "기타";

    private Long getUserId() {
        String principal = (String) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return Long.parseLong(principal);
    }

    // POST /api/qna - 1:1 문의 등록
    @PostMapping
    public ResponseEntity<DataVO> createInquiry(@RequestBody QnaCreateRequest request) {
        if (request.getTitle() == null || request.getTitle().isBlank()
                || request.getInquiry() == null || request.getInquiry().isBlank()) {
            return ResponseEntity.ok(new DataVO(false, "제목과 문의 내용을 입력해주세요.", null));
        }
        if (request.getTitle().length() > MAX_TITLE_LENGTH) {
            return ResponseEntity.ok(new DataVO(false, "제목은 " + MAX_TITLE_LENGTH + "자 이내로 입력해주세요.", null));
        }
        if (request.getInquiry().length() > MAX_INQUIRY_LENGTH) {
            return ResponseEntity.ok(new DataVO(false, "문의 내용은 " + MAX_INQUIRY_LENGTH + "자 이내로 입력해주세요.", null));
        }
        String category = request.getCategory();
        if (category == null || category.isBlank()) {
            category = DEFAULT_CATEGORY;
        } else if (!ALLOWED_CATEGORIES.contains(category)) {
            return ResponseEntity.ok(new DataVO(false, "올바르지 않은 문의 카테고리입니다.", null));
        }
        var saved = qnaService.createInquiry(getUserId(), request.getTitle(), category, request.getInquiry());
        return ResponseEntity.ok(new DataVO(true, "문의가 등록되었습니다.", saved));
    }

    // GET /api/qna/mine - 내 문의 목록 (최신순, 답변 포함)
    @GetMapping("/mine")
    public ResponseEntity<DataVO> getMyInquiries() {
        return ResponseEntity.ok(new DataVO(true, "내 문의 목록 조회 성공", qnaService.getMyInquiries(getUserId())));
    }
}
