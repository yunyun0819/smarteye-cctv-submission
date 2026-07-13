package com.study.smarteyecctvintellij.admin.controller;

import com.study.smarteyecctvintellij.admin.service.AdminService;
import com.study.smarteyecctvintellij.admin.vo.*;
import com.study.smarteyecctvintellij.camera.service.CameraService;
import com.study.smarteyecctvintellij.camera.vo.CameraResponse;
import com.study.smarteyecctvintellij.common.vo.DataVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
public class AdminController {

    private final AdminService adminService;
    private final CameraService cameraService;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    // ════ 사용자 관리 ════

    // GET /admin/users
    @GetMapping("/users")
    public ResponseEntity<DataVO> getUserList() {
        List<UsersVO> list = adminService.getUserList();
        return ResponseEntity.ok(new DataVO(true, "사용자 목록 조회 성공", list));
    }

    // GET /admin/users/{u_email}
    @GetMapping("/users/{u_email}")
    public ResponseEntity<DataVO> getUserDetail(@PathVariable String u_email) {
        UsersVO vo = adminService.getUserDetail(u_email);
        return ResponseEntity.ok(new DataVO(true, "사용자 상세 조회 성공", vo));
    }

    // GET /admin/users/{u_id}/cctv — 해당 사용자가 등록한 카메라 목록 (camera.u_id 기준)
    @GetMapping("/users/{u_id}/cctv")
    public ResponseEntity<DataVO> getUserCCTV(@PathVariable("u_id") String u_id) {
        List<CameraResponse> list = cameraService.getCamerasByUser(u_id);
        return ResponseEntity.ok(new DataVO(true, "사용자 CCTV 조회 성공", list));
    }

    // POST /admin/users
    @PostMapping("/users")
    public ResponseEntity<DataVO> addUser(@RequestBody UsersVO uvo) {
        uvo.setU_password(passwordEncoder.encode(uvo.getU_password()));
        int result = adminService.addUser(uvo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "사용자 추가 성공" : "사용자 추가 실패", null));
    }

    // PATCH /admin/users/role
    @PatchMapping("/users/role")
    public ResponseEntity<DataVO> updateUserRole(@RequestBody UsersVO uvo) {
        int result = adminService.updateUserRole(uvo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "역할 변경 성공" : "역할 변경 실패", null));
    }

    // PATCH /admin/users/plan
    @PatchMapping("/users/plan")
    public ResponseEntity<DataVO> updateUserPlan(@RequestBody UsersVO uvo) {
        int result = adminService.updateUserPlan(uvo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "플랜 변경 성공" : "플랜 변경 실패", null));
    }

    // PATCH /admin/users/{u_email}/lock
    @PatchMapping("/users/{u_email}/lock")
    public ResponseEntity<DataVO> toggleUserLock(@PathVariable String u_email) {
        int result = adminService.toggleUserLock(u_email);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "잠금 상태 변경 성공" : "잠금 상태 변경 실패", null));
    }

    // DELETE /admin/users/{u_email}
    @DeleteMapping("/users/{u_email}")
    public ResponseEntity<DataVO> deleteUser(@PathVariable String u_email) {
        int result = adminService.deleteUser(u_email);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "사용자 삭제 성공" : "사용자 삭제 실패", null));
    }

    // POST /admin/users/check-email — 신규 사용자 등록 폼 이메일 중복 확인
    @PostMapping("/users/check-email")
    public ResponseEntity<DataVO> checkUserEmail(@RequestBody UsersVO uvo) {
        boolean available = adminService.isUserEmailAvailable(uvo.getU_email());
        return ResponseEntity.ok(new DataVO(available, available ? "사용 가능한 이메일입니다." : "이미 등록된 이메일입니다.", null));
    }

    // ════ 회사 관리 ════

    // GET /admin/companies
    @GetMapping("/companies")
    public ResponseEntity<DataVO> getCompanyList() {
        List<CompanyVO> list = adminService.getCompanyList();
        return ResponseEntity.ok(new DataVO(true, "회사 목록 조회 성공", list));
    }

    // POST /admin/companies/check-email — 회사 등록 폼 이메일 중복 확인
    @PostMapping("/companies/check-email")
    public ResponseEntity<DataVO> checkCompanyEmail(@RequestBody CompanyVO cvo) {
        boolean available = adminService.isCompanyEmailAvailable(cvo.getCmp_email());
        return ResponseEntity.ok(new DataVO(available, available ? "사용 가능한 이메일입니다." : "이미 등록된 이메일입니다.", null));
    }

    // POST /admin/companies/check-business-number — 회사 등록 폼 사업자등록번호 중복 확인
    @PostMapping("/companies/check-business-number")
    public ResponseEntity<DataVO> checkCompanyBusinessNumber(@RequestBody CompanyVO cvo) {
        boolean available = adminService.isCompanyBusinessNumberAvailable(cvo.getCmp_business_number());
        return ResponseEntity.ok(new DataVO(available, available ? "사용 가능한 사업자등록번호입니다." : "이미 등록된 사업자등록번호입니다.", null));
    }

    // GET /admin/companies/{cmp_id}/cctv — 회사 소속 사원 전체의 카메라 목록 (사원별 u_id로 camera 테이블 조회 후 합침)
    @GetMapping("/companies/{cmp_id}/cctv")
    public ResponseEntity<DataVO> getCompanyCCTV(@PathVariable("cmp_id") long cmp_id) {
        List<CameraResponse> list = adminService.getCompanyUsers(cmp_id).stream()
                .flatMap(u -> cameraService.getCamerasByUser(String.valueOf(u.getU_id())).stream())
                .toList();
        return ResponseEntity.ok(new DataVO(true, "회사 CCTV 조회 성공", list));
    }

    // GET /admin/companies/{cmp_id}/users
    @GetMapping("/companies/{cmp_id}/users")
    public ResponseEntity<DataVO> getCompanyUsers(@PathVariable long cmp_id) {
        List<UsersVO> list = adminService.getCompanyUsers(cmp_id);
        return ResponseEntity.ok(new DataVO(true, "회사 사원 목록 조회 성공", list));
    }

    // POST /admin/companies
    @PostMapping("/companies")
    public ResponseEntity<DataVO> addCompany(@RequestBody CompanyVO cvo) {
        cvo.setCmp_password(passwordEncoder.encode(cvo.getCmp_password()));
        int result = adminService.addCompany(cvo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "회사 추가 성공" : "회사 추가 실패", null));
    }

    // PATCH /admin/companies/{cmp_id}/approve (가입 승인 : cmp_status PENDING → ACTIVE)
    @PatchMapping("/companies/{cmp_id}/approve")
    public ResponseEntity<DataVO> approveCompany(@PathVariable long cmp_id) {
        int result = adminService.approveCompany(cmp_id);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "회사 승인 성공" : "회사 승인 실패", null));
    }

    // PATCH /admin/companies/{cmp_id}/lock
    @PatchMapping("/companies/{cmp_id}/lock")
    public ResponseEntity<DataVO> toggleCompanyLock(@PathVariable long cmp_id) {
        int result = adminService.toggleCompanyLock(cmp_id);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "회사 잠금 상태 변경 성공" : "회사 잠금 상태 변경 실패", null));
    }

    // DELETE /admin/companies/{cmp_id}
    @DeleteMapping("/companies/{cmp_id}")
    public ResponseEntity<DataVO> deleteCompany(@PathVariable long cmp_id) {
        int result = adminService.deleteCompany(cmp_id);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "회사 삭제 성공" : "회사 삭제 실패", null));
    }

    // PATCH /admin/companies/plan (회사 계정 + 사원 전체에 동일한 플랜 적용)
    @PatchMapping("/companies/plan")
    public ResponseEntity<DataVO> changeCompanyPlan(@RequestBody CompanyVO cvo) {
        int result = adminService.changeCompanyPlan(cvo.getCmp_id(), cvo.getCmp_plan());
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "회사 플랜 변경 성공" : "회사 플랜 변경 실패", null));
    }

    // ════ 로그인 이력 ════

    // GET /admin/history
    @GetMapping("/history")
    public ResponseEntity<DataVO> getLoginHistory() {
        List<LoginHistoryVO1> list = adminService.getLoginHistory();
        return ResponseEntity.ok(new DataVO(true, "로그인 이력 조회 성공", list));
    }

    // GET /admin/history/{u_email}
    @GetMapping("/history/{u_email}")
    public ResponseEntity<DataVO> getLoginHistoryByUser(@PathVariable String u_email) {
        List<LoginHistoryVO1> list = adminService.getLoginHistoryByUser(u_email);
        return ResponseEntity.ok(new DataVO(true, "사용자 로그인 이력 조회 성공", list));
    }

    // ════ 감사 로그 ════

    // GET /admin/audit
    @GetMapping("/audit")
    public ResponseEntity<DataVO> getAuditLog() {
        List<AuditLogVO> list = adminService.getAuditLog();
        return ResponseEntity.ok(new DataVO(true, "감사 로그 조회 성공", list));
    }

    // GET /admin/audit/{u_email}
    @GetMapping("/audit/{u_email}")
    public ResponseEntity<DataVO> getAuditLogByUser(@PathVariable String u_email) {
        List<AuditLogVO> list = adminService.getAuditLogByUser(u_email);
        return ResponseEntity.ok(new DataVO(true, "사용자 감사 로그 조회 성공", list));
    }

    // POST /admin/audit
    @PostMapping("/audit")
    public ResponseEntity<DataVO> addAuditLog(@RequestBody AuditLogVO alvo) {
        int result = adminService.addAuditLog(alvo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "감사 로그 저장 성공" : "감사 로그 저장 실패", null));
    }

    // ════ 권한 관리 ════

    // GET /admin/authority
    @GetMapping("/authority")
    public ResponseEntity<DataVO> getAuthority() {
        List<AuthorityVO> list = adminService.getAuthority();
        return ResponseEntity.ok(new DataVO(true, "권한 조회 성공", list));
    }

    // PUT /admin/authority
    @PutMapping("/authority")
    public ResponseEntity<DataVO> updateAuthority(@RequestBody List<AuthorityVO> auList) {
        int result = adminService.updateAuthority(auList);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "권한 수정 성공" : "권한 수정 실패", null));
    }

    // ════ 보안 설정 ════

    // GET /admin/security
    @GetMapping("/security")
    public ResponseEntity<DataVO> getSecuritySettings() {
        List<SecuritySettingVO> list = adminService.getSecuritySettings();
        return ResponseEntity.ok(new DataVO(true, "보안 설정 조회 성공", list));
    }

    // PUT /admin/security
    @PutMapping("/security")
    public ResponseEntity<DataVO> updateSecuritySetting(@RequestBody SecuritySettingVO ssvo) {
        int result = adminService.updateSecuritySetting(ssvo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "보안 설정 수정 성공" : "보안 설정 수정 실패", null));
    }

    // POST /admin/security (IP 화이트리스트처럼 같은 ss_name으로 새 값 행을 추가할 때 사용)
    @PostMapping("/security")
    public ResponseEntity<DataVO> addSecuritySetting(@RequestBody SecuritySettingVO ssvo) {
        int result = adminService.addSecuritySetting(ssvo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "보안 설정 항목 추가 성공" : "보안 설정 항목 추가 실패", null));
    }

    // DELETE /admin/security/{ss_id}
    @DeleteMapping("/security/{ss_id}")
    public ResponseEntity<DataVO> deleteSecuritySetting(@PathVariable int ss_id) {
        int result = adminService.deleteSecuritySetting(ss_id);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "보안 설정 항목 삭제 성공" : "보안 설정 항목 삭제 실패", null));
    }

    // ════ 약관 관리 ════

    // GET /admin/terms
    @GetMapping("/terms")
    public ResponseEntity<DataVO> getTermsList() {
        List<TermsVO> list = adminService.getTermsList();
        return ResponseEntity.ok(new DataVO(true, "약관 목록 조회 성공", list));
    }

    // GET /admin/terms/{t_id}
    @GetMapping("/terms/{t_id}")
    public ResponseEntity<DataVO> getTermDetail(@PathVariable int t_id) {
        TermsVO vo = adminService.getTermDetail(t_id);
        return ResponseEntity.ok(new DataVO(true, "약관 상세 조회 성공", vo));
    }

    // POST /admin/terms
    @PostMapping("/terms")
    public ResponseEntity<DataVO> addTerm(@RequestBody TermsVO tvo) {
        int result = adminService.addTerm(tvo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "약관 추가 성공" : "약관 추가 실패", null));
    }

    // PUT /admin/terms
    @PutMapping("/terms")
    public ResponseEntity<DataVO> updateTerm(@RequestBody TermsVO tvo) {
        int result = adminService.updateTerm(tvo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "약관 수정 성공" : "약관 수정 실패", null));
    }

    // PATCH /admin/terms/{t_id}/publish
    @PatchMapping("/terms/{t_id}/publish")
    public ResponseEntity<DataVO> publishTerm(@PathVariable int t_id) {
        int result = adminService.publishTerm(t_id);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "약관 게시 성공" : "약관 게시 실패", null));
    }

    // DELETE /admin/terms/{t_id}
    @DeleteMapping("/terms/{t_id}")
    public ResponseEntity<DataVO> deleteTerm(@PathVariable int t_id) {
        int result = adminService.deleteTerm(t_id);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "약관 삭제 성공" : "약관 삭제 실패", null));
    }

    // ════ 관리자 계정 관리 ════

    // GET /admin/admins
    @GetMapping("/admins")
    public ResponseEntity<DataVO> getAdminList() {
        List<UsersVO> list = adminService.getAdminList();
        return ResponseEntity.ok(new DataVO(true, "관리자 목록 조회 성공", list));
    }

    // POST /admin/admins
    @PostMapping("/admins")
    public ResponseEntity<DataVO> addAdmin(@RequestBody UsersVO uvo) {
        uvo.setU_password(passwordEncoder.encode(uvo.getU_password()));
        int result = adminService.addAdmin(uvo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "관리자 추가 성공" : "관리자 추가 실패", null));
    }

    // PATCH /admin/admins/{u_email}/lock
    @PatchMapping("/admins/{u_email}/lock")
    public ResponseEntity<DataVO> toggleAdminLock(@PathVariable String u_email) {
        int result = adminService.toggleAdminLock(u_email);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "관리자 잠금 상태 변경 성공" : "관리자 잠금 상태 변경 실패", null));
    }

    // DELETE /admin/admins/{u_email}
    @DeleteMapping("/admins/{u_email}")
    public ResponseEntity<DataVO> deleteAdmin(@PathVariable String u_email) {
        int result = adminService.deleteAdmin(u_email);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "관리자 삭제 성공" : "관리자 삭제 실패", null));
    }

    // ════ Q&A 관리 ════

    // GET /admin/qna
    @GetMapping("/qna")
    public ResponseEntity<DataVO> getQnAList() {
        List<QnaVO> list = adminService.getQnAList();
        return ResponseEntity.ok(new DataVO(true, "Q&A 목록 조회 성공", list));
    }

    // GET /admin/qna/{qa_id}
    @GetMapping("/qna/{qa_id}")
    public ResponseEntity<DataVO> getQnADetail(@PathVariable int qa_id) {
        QnaVO vo = adminService.getQnADetail(qa_id);
        return ResponseEntity.ok(new DataVO(true, "Q&A 상세 조회 성공", vo));
    }

    // POST /admin/qna/answer
    @PostMapping("/qna/answer")
    public ResponseEntity<DataVO> saveQnAAnswer(@RequestBody QnaVO qavo) {
        // 이미 답변 완료/반려된 문의는 답변 수정 불가
        QnaVO before = adminService.getQnADetail(qavo.getQa_id());
        if (before != null && ("answered".equals(before.getQa_result()) || "rejected".equals(before.getQa_result()))) {
            return ResponseEntity.ok(new DataVO(false, "이미 답변이 완료된 문의는 수정할 수 없습니다.", null));
        }
        int result = adminService.saveQnAAnswer(qavo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "Q&A 답변 저장 성공" : "Q&A 답변 저장 실패", null));
    }

    // GET /admin/qna/{qa_id}/ai-draft — AI 답변 초안 생성 (FastAPI /qna/suggest-answer 프록시)
    @GetMapping("/qna/{qa_id}/ai-draft")
    public ResponseEntity<DataVO> getQnAAiDraft(@PathVariable int qa_id,
                                                 @RequestParam(defaultValue = "local") String source) {
        QnaAiDraftVO draft = adminService.getQnAAiDraft(qa_id, source);
        if (draft == null) {
            return ResponseEntity.ok(new DataVO(false, "AI 답변 초안 생성에 실패했습니다.", null));
        }
        return ResponseEntity.ok(new DataVO(true, "AI 답변 초안 생성 성공", draft));
    }

    // ════ 공지 관리 ════

    // GET /admin/notice
    @GetMapping("/notice")
    public ResponseEntity<DataVO> getNoticeList() {
        List<NoticeVO> list = adminService.getNoticeList();
        return ResponseEntity.ok(new DataVO(true, "공지 목록 조회 성공", list));
    }

    // POST /admin/notice
    @PostMapping("/notice")
    public ResponseEntity<DataVO> addNotice(@RequestBody NoticeVO novo) {
        int result = adminService.addNotice(novo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "공지 등록 성공" : "공지 등록 실패", null));
    }

    // POST /admin/notice/save
    @PostMapping("/notice/save")
    public ResponseEntity<DataVO> saveNotice(@RequestBody NoticeVO novo) {
        int result = adminService.saveNotice(novo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "공지 임시저장 성공" : "공지 임시저장 실패", null));
    }

    // PUT /admin/notice
    @PutMapping("/notice")
    public ResponseEntity<DataVO> updateNotice(@RequestBody NoticeVO novo) {
        int result = adminService.updateNotice(novo);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "공지 수정 성공" : "공지 수정 실패", null));
    }

    // PATCH /admin/notice/{no_id}/top — 상단 고정 전용(no_top만 변경, 다른 필드는 건드리지 않음)
    @PatchMapping("/notice/{no_id}/top")
    public ResponseEntity<DataVO> toggleNoticeTop(@PathVariable int no_id, @RequestParam boolean no_top) {
        int result = adminService.toggleNoticeTop(no_id, no_top);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "상단 고정 설정 성공" : "상단 고정 설정 실패", null));
    }

    // DELETE /admin/notice/{no_id}
    @DeleteMapping("/notice/{no_id}")
    public ResponseEntity<DataVO> deleteNotice(@PathVariable int no_id) {
        int result = adminService.deleteNotice(no_id);
        return ResponseEntity.ok(new DataVO(result > 0, result > 0 ? "공지 삭제 성공" : "공지 삭제 실패", null));
    }
}
