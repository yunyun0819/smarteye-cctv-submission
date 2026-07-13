package com.study.smarteyecctvintellij.admin.service;

import com.study.smarteyecctvintellij.admin.mapper.AdminMapper;
import com.study.smarteyecctvintellij.admin.vo.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminServiceImpl implements AdminService {

    private static final String NO_TARGET_EMAIL = "-";

    private final AdminMapper adminMapper;
    private final QnaAiAssistService qnaAiAssistService;

    // 생성·수정·삭제 발생 시 AuditLogVO에 맞춰 감사 로그 기록
    // TODO: JWT 인증/세션 기능이 아직 구현되지 않아(다른 팀원 작업 예정) 수행자 정보를 더미 데이터로 대체함.
    //       JWT 세션·액세스 토큰 기능이 완성되면 아래 주석 처리된 코드로 교체해서 실제 접속자 정보를 사용할 것.
    private void logAudit(String type, String target, String targetEmail, String context) {
        // 더미 데이터 (JWT 인증 연동 전까지 임시 사용)
        String source = "DUMMY_ADMIN";
        String sourceRole = "어드민";
        String sourceEmail = "dummy@smarteye.kr";

        // ── JWT 인증 연동 완료 후 아래 코드로 교체 ──────────────────────
        // try {
        //     Object principal = SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        //     UsersVO actor = adminMapper.getUserById(Long.parseLong(String.valueOf(principal)));
        //     if (actor != null) {
        //         source = actor.getU_nickname();
        //         sourceRole = actor.getU_role();
        //         sourceEmail = actor.getU_email();
        //     }
        // } catch (Exception e) {
        //     log.warn("감사 로그 수행자 조회 실패", e);
        // }
        // ────────────────────────────────────────────────────────────

        AuditLogVO alvo = new AuditLogVO();
        alvo.setAl_source(source);
        alvo.setAl_source_role(sourceRole);
        alvo.setAl_source_email(sourceEmail);
        alvo.setAl_type(type);
        alvo.setAl_target(target);
        alvo.setAl_target_email(targetEmail == null || targetEmail.isBlank() ? NO_TARGET_EMAIL : targetEmail);
        alvo.setAl_context(context);
        adminMapper.addAuditLog(alvo, LocalDateTime.now());
    }

    @Override
    public List<UsersVO> getUserList() {
        List<UsersVO> list = adminMapper.getUserList();
        for (UsersVO uvo : list) {
            if (uvo.getCmp_id() > 0) {
                uvo.setC_name(adminMapper.getCompanyName(uvo.getCmp_id()));
            }
        }
        return list;
    }

    @Override
    public UsersVO getUserDetail(String u_email) {
        UsersVO uvo = adminMapper.getUserDetail(u_email);
        if (uvo != null && uvo.getCmp_id() > 0) {
            uvo.setC_name(adminMapper.getCompanyName(uvo.getCmp_id()));
        }
        return uvo;
    }

    @Override
    public int addUser(UsersVO uvo) {
        int result = adminMapper.addUser(uvo);
        if (result > 0) {
            logAudit("CREATE", uvo.getU_nickname(), uvo.getU_email(),
                    "신규 사용자 계정 생성 (" + uvo.getU_account_type() + " · " + uvo.getU_role() + ")");
        }
        return result;
    }

    @Override
    public int updateUserRole(UsersVO uvo) {
        UsersVO before = adminMapper.getUserDetail(uvo.getU_email());
        LocalDateTime now = LocalDateTime.now();
        int result = adminMapper.updateUserRole(uvo, now);
        if (result > 0) {
            String name = before != null ? before.getU_nickname() : uvo.getU_email();
            String prevRole = before != null ? before.getU_role() : "-";
            logAudit("UPDATE", name, uvo.getU_email(), "역할 변경: " + prevRole + " → " + uvo.getU_role());
        }
        return result;
    }

    @Override
    public int updateUserPlan(UsersVO uvo) {
        UsersVO before = adminMapper.getUserDetail(uvo.getU_email());
        LocalDateTime now = LocalDateTime.now();
        int result = adminMapper.updateUserPlan(uvo.getU_email(), uvo.getU_plan(), now);
        if (result > 0) {
            String name = before != null ? before.getU_nickname() : uvo.getU_email();
            String prevPlan = before != null ? before.getU_plan() : "-";
            logAudit("UPDATE", name, uvo.getU_email(), "플랜 변경: " + prevPlan + " → " + uvo.getU_plan());
        }
        return result;
    }

    @Override
    public boolean isUserEmailAvailable(String u_email) {
        return adminMapper.countUserByEmail(u_email) == 0;
    }

    @Override
    public int toggleUserLock(String u_email) {
        UsersVO before = adminMapper.getUserDetail(u_email);
        LocalDateTime now = LocalDateTime.now();
        int result = adminMapper.toggleUserLock(u_email, now, now.plusDays(5));
        if (result > 0) {
            boolean willUnlock = before != null && "SUSPENDED".equals(before.getU_status());
            String name = before != null ? before.getU_nickname() : u_email;
            logAudit(willUnlock ? "UPDATE" : "LOCK", name, u_email, willUnlock ? "계정 잠금 해제" : "계정 수동 잠금 처리");
        }
        return result;
    }

    @Override
    public int deleteUser(String u_email) {
        UsersVO before = adminMapper.getUserDetail(u_email);
        LocalDateTime now = LocalDateTime.now();
        int result = adminMapper.deleteUser(u_email, now);
        if (result > 0) {
            logAudit("DELETE", before != null ? before.getU_nickname() : u_email, u_email, "사용자 계정 삭제");
        }
        return result;
    }

    @Override
    public List<CompanyVO> getCompanyList() {
        return adminMapper.getCompanyList();
    }

    @Override
    public List<UsersVO> getCompanyUsers(long cmp_id) {
        return adminMapper.getCompanyUsers(cmp_id);
    }

    @Override
    @Transactional
    public int addCompany(CompanyVO cvo) {
        LocalDateTime now = LocalDateTime.now();
        int result = adminMapper.addCompany(cvo, now);
        if (result > 0) {
            logAudit("CREATE", cvo.getCmp_name(), cvo.getCmp_email(), "신규 회사 계정 생성 (승인 대기)");
            createDefaultEmployee(cvo);
        }
        return result;
    }

    @Override
    public boolean isCompanyEmailAvailable(String cmp_email) {
        return adminMapper.countCompanyByEmail(cmp_email) == 0;
    }

    @Override
    public boolean isCompanyBusinessNumberAvailable(String cmp_business_number) {
        return adminMapper.countCompanyByBusinessNumber(cmp_business_number) == 0;
    }

    // 회사 생성 직후 해당 회사 소속 임시 사원 계정을 자동 생성
    // 사번 0(예약, 실제 사원은 1번부터) / 유형 CORPORATE / 이메일 랜덤(중복 방지) / 비밀번호 없음 / 역할 관리자 / 플랜은 회사 플랜 상속
    private void createDefaultEmployee(CompanyVO cvo) {
        if (cvo.getCmp_id() == null) {
            log.warn("회사 생성 키를 얻지 못해 임시 사원 자동 생성을 건너뜁니다: {}", cvo.getCmp_name());
            return;
        }
        String email;
        do {
            email = "temp_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10) + "@smarteye.temp";
        } while (adminMapper.countUserByEmail(email) > 0);

        UsersVO uvo = new UsersVO();
        uvo.setU_account_type("CORPORATE");
        uvo.setU_email(email);
        uvo.setU_password(null);
        uvo.setU_nickname("임시 사원");
        uvo.setU_employee_id("0");
        uvo.setU_role("관리자");
        uvo.setU_plan(cvo.getCmp_plan());
        uvo.setU_company(cvo.getCmp_name());
        uvo.setCmp_id(cvo.getCmp_id());
        int r = adminMapper.addCompanyEmployee(uvo);
        if (r > 0) {
            logAudit("CREATE", uvo.getU_nickname(), uvo.getU_email(),
                    "회사(" + cvo.getCmp_name() + ") 생성에 따른 임시 사원 자동 생성 (사번 000000 · 관리자)");
        }
    }

    // 회사 가입 승인 : cmp_status를 PENDING → ACTIVE로 전환
    @Override
    public int approveCompany(long cmp_id) {
        CompanyVO c = adminMapper.getCompanyBasicInfo(cmp_id);
        int result = adminMapper.approveCompany(cmp_id);
        if (result > 0) {
            logAudit("UPDATE", c != null ? c.getCmp_name() : String.valueOf(cmp_id), c != null ? c.getCmp_email() : null, "회사 가입 승인");
        }
        return result;
    }

    // 회사 자체의 현재 잠금 상태(cmp_status = SUSPENDED 여부)를 기준으로 잠금/해제 여부를 정해서 회사 + 소속 계정 전체에 동일하게 적용
    @Override
    @Transactional
    public int toggleCompanyLock(long cmp_id) {
        CompanyVO c = adminMapper.getCompanyBasicInfo(cmp_id);
        boolean isLocked = c != null && "SUSPENDED".equals(c.getCmp_status());
        int result = adminMapper.updateCompanyLockStatus(cmp_id, !isLocked);
        if (result > 0) {
            LocalDateTime now = LocalDateTime.now();
            adminMapper.applyCompanyLock(cmp_id, !isLocked, now, now.plusDays(5));
            String name = c.getCmp_name();
            String email = c.getCmp_email();
            logAudit(isLocked ? "UPDATE" : "LOCK", name, email, isLocked ? "회사 계정 잠금 해제" : "회사 계정 잠금");
        }
        return result;
    }

    // 회사 삭제 : company 테이블 자체를 탈퇴 처리하고, 소속 계정(회사 계정 + 사원 전체)도 함께 탈퇴 처리
    @Override
    @Transactional
    public int deleteCompany(long cmp_id) {
        CompanyVO c = adminMapper.getCompanyBasicInfo(cmp_id);
        int result = adminMapper.deleteCompany(cmp_id);
        adminMapper.deleteCompanyUsers(cmp_id, LocalDateTime.now());
        if (result > 0) {
            logAudit("DELETE", c != null ? c.getCmp_name() : String.valueOf(cmp_id), c != null ? c.getCmp_email() : null, "회사 계정 삭제");
        }
        return result;
    }

    // 회사 플랜 변경 : company 테이블 + 소속 사원 전체를 하나의 트랜잭션으로 함께 변경
    @Override
    @Transactional
    public int changeCompanyPlan(long cmp_id, String com_plan) {
        CompanyVO c = adminMapper.getCompanyBasicInfo(cmp_id);
        String name = c != null ? c.getCmp_name() : String.valueOf(cmp_id);
        String email = c != null ? c.getCmp_email() : null;

        int result = adminMapper.changeCompanyPlanCompany(cmp_id, com_plan);
        if (result > 0) {
            logAudit("UPDATE", name, email, "회사 플랜 변경: " + com_plan);
        }

        int result2 = adminMapper.changeCompanyPlanUser(cmp_id, com_plan, LocalDateTime.now());
        if (result2 > 0) {
            logAudit("UPDATE", name, email, "회사 플랜 변경에 따른 소속 사원 플랜 일괄 변경 (" + result2 + "명): " + com_plan);
        }
        return result;
    }

    @Override
    public List<LoginHistoryVO1> getLoginHistory() {
        return adminMapper.getLoginHistory();
    }

    @Override
    public List<LoginHistoryVO1> getLoginHistoryByUser(String u_email) {
        return adminMapper.getLoginHistoryByUser(u_email);
    }

    @Override
    public List<AuditLogVO> getAuditLog() {
        return adminMapper.getAuditLog();
    }

    @Override
    public List<AuditLogVO> getAuditLogByUser(String u_email) {
        return adminMapper.getAuditLogByUser(u_email);
    }

    @Override
    public int addAuditLog(AuditLogVO alvo) {
        return adminMapper.addAuditLog(alvo, LocalDateTime.now());
    }

    // authority.au_role은 영어(manager/operator/viewer)로 저장됨 → 감사 로그에는 한국어 라벨로 기록
    private String auRoleLabel(String au_role) {
        if ("manager".equals(au_role)) return "관리자";
        if ("operator".equals(au_role)) return "운영자";
        if ("viewer".equals(au_role)) return "뷰어";
        return au_role;
    }

    @Override
    public List<AuthorityVO> getAuthority() {
        return adminMapper.getAuthority();
    }

    @Override
    @Transactional
    public int updateAuthority(List<AuthorityVO> auList) {
        int result = 0;
        List<String> updatedRoles = new ArrayList<>();
        for (AuthorityVO auvo : auList) {
            int r = adminMapper.updateAuthority(auvo);
            result += r;
            if (r > 0) {
                updatedRoles.add(auRoleLabel(auvo.getAu_role()));
            }
        }
        // 역할별로 남기지 않고 적용 1회당 감사 로그 1개만 기록 (변경된 역할은 한국어 라벨로 묶어서 표기)
        if (result > 0) {
            logAudit("UPDATE", String.join(", ", updatedRoles), null, "역할별 권한 설정 변경");
        }
        return result;
    }

    @Override
    public List<SecuritySettingVO> getSecuritySettings() {
        return adminMapper.getSecuritySettings();
    }

    @Override
    public int updateSecuritySetting(SecuritySettingVO ssvo) {
        int result = adminMapper.updateSecuritySetting(ssvo, LocalDateTime.now());
        if (result > 0) {
            logAudit("UPDATE", "시스템", null, "보안 설정 수정");
        }
        return result;
    }

    @Override
    public int addSecuritySetting(SecuritySettingVO ssvo) {
        int result = adminMapper.addSecuritySetting(ssvo, LocalDateTime.now());
        if (result > 0) {
            logAudit("CREATE", "시스템", null, "보안 설정 항목 추가 (" + ssvo.getSs_name() + ")");
        }
        return result;
    }

    @Override
    public int deleteSecuritySetting(int ss_id) {
        int result = adminMapper.deleteSecuritySetting(ss_id);
        if (result > 0) {
            logAudit("DELETE", "시스템", null, "보안 설정 항목 삭제");
        }
        return result;
    }

    @Override
    public List<TermsVO> getTermsList() {
        return adminMapper.getTermsList();
    }

    @Override
    public TermsVO getTermDetail(int t_id) {
        return adminMapper.getTermDetail(t_id);
    }

    @Override
    public int addTerm(TermsVO tvo) {
        int result = adminMapper.addTerm(tvo, LocalDateTime.now());
        if (result > 0) {
            logAudit("CREATE", tvo.getT_title(), null, "신규 약관 추가 (v" + tvo.getT_version() + ")");
        }
        return result;
    }

    @Override
    public int updateTerm(TermsVO tvo) {
        int result = adminMapper.updateTerm(tvo, LocalDateTime.now());
        if (result > 0) {
            logAudit("UPDATE", tvo.getT_title(), null, "약관 수정 (v" + tvo.getT_version() + ")");
        }
        return result;
    }

    @Override
    public int publishTerm(int t_id) {
        TermsVO before = adminMapper.getTermDetail(t_id);
        int result = adminMapper.publishTerm(t_id, LocalDateTime.now());
        if (result > 0) {
            logAudit("UPDATE", before != null ? before.getT_title() : ("약관 #" + t_id), null, "약관 게시");
        }
        return result;
    }

    @Override
    public int deleteTerm(int t_id) {
        TermsVO before = adminMapper.getTermDetail(t_id);
        int result = adminMapper.deleteTerm(t_id);
        if (result > 0) {
            logAudit("DELETE", before != null ? before.getT_title() : ("약관 #" + t_id), null, "약관 삭제");
        }
        return result;
    }

    @Override
    public List<UsersVO> getAdminList() {
        return adminMapper.getAdminList();
    }

    @Override
    public int addAdmin(UsersVO uvo) {
        int result = adminMapper.addAdmin(uvo);
        if (result > 0) {
            logAudit("CREATE", uvo.getU_nickname(), uvo.getU_email(), "신규 관리자 계정 생성 (" + uvo.getU_role() + ")");
        }
        return result;
    }

    @Override
    public int toggleAdminLock(String u_email) {
        UsersVO before = adminMapper.getUserDetail(u_email);
        LocalDateTime now = LocalDateTime.now();
        int result = adminMapper.toggleAdminLock(u_email, now, now.plusDays(5));
        if (result > 0) {
            boolean willUnlock = before != null && "SUSPENDED".equals(before.getU_status());
            String name = before != null ? before.getU_nickname() : u_email;
            logAudit(willUnlock ? "UPDATE" : "LOCK", name, u_email, willUnlock ? "관리자 계정 잠금 해제" : "관리자 계정 잠금");
        }
        return result;
    }

    @Override
    public int deleteAdmin(String u_email) {
        UsersVO before = adminMapper.getUserDetail(u_email);
        int result = adminMapper.deleteAdmin(u_email, LocalDateTime.now());
        if (result > 0) {
            logAudit("DELETE", before != null ? before.getU_nickname() : u_email, u_email, "관리자 계정 삭제");
        }
        return result;
    }

    @Override
    public List<QnaVO> getQnAList() {
        return adminMapper.getQnAList();
    }

    @Override
    public QnaVO getQnADetail(int qa_id) {
        return adminMapper.getQnADetail(qa_id);
    }

    @Override
    public int saveQnAAnswer(QnaVO qavo) {
        QnaVO before = adminMapper.getQnADetail(qavo.getQa_id());
        int result = adminMapper.saveQnAAnswer(qavo, LocalDateTime.now());
        if (result > 0) {
            String title = before != null ? before.getQa_title() : ("Q&A #" + qavo.getQa_id());
            String email = before != null ? before.getU_email() : null;
            logAudit("CREATE", title, email, "Q&A 답변 등록");
        }
        return result;
    }

    @Override
    public QnaAiDraftVO getQnAAiDraft(int qa_id, String modelSource) {
        QnaVO qna = adminMapper.getQnADetail(qa_id);
        if (qna == null) {
            return null;
        }
        return qnaAiAssistService.getDraft(qna, modelSource);
    }

    @Override
    public List<NoticeVO> getNoticeList() {
        return adminMapper.getNoticeList();
    }

    @Override
    public int addNotice(NoticeVO novo) {
        int result = adminMapper.addNotice(novo, LocalDateTime.now());
        if (result > 0) {
            logAudit("CREATE", novo.getNo_title(), novo.getU_email(), "공지 등록");
        }
        return result;
    }

    @Override
    public int saveNotice(NoticeVO novo) {
        int result = adminMapper.saveNotice(novo);
        if (result > 0) {
            logAudit("UPDATE", novo.getNo_title(), novo.getU_email(), "공지 임시저장");
        }
        return result;
    }

    @Override
    public int updateNotice(NoticeVO novo) {
        int result = adminMapper.updateNotice(novo, LocalDateTime.now());
        if (result > 0) {
            logAudit("UPDATE", novo.getNo_title(), novo.getU_email(), "공지 등록/수정 게시");
        }
        return result;
    }

    // 상단 고정 전용: no_top만 변경 — updateNotice/saveNotice를 타면 no_editreg가 갱신되어 목록에 '*수정됨'이 잘못 표시되므로 분리
    @Override
    public int toggleNoticeTop(int no_id, boolean no_top) {
        String title = adminMapper.getNoticeTitle(no_id);
        int result = adminMapper.toggleNoticeTop(no_id, no_top);
        if (result > 0) {
            logAudit("UPDATE", title != null ? title : ("공지 #" + no_id), null, no_top ? "공지 상단 고정" : "공지 상단 고정 해제");
        }
        return result;
    }

    @Override
    public int deleteNotice(int no_id) {
        String title = adminMapper.getNoticeTitle(no_id);
        int result = adminMapper.deleteNotice(no_id);
        if (result > 0) {
            logAudit("DELETE", title != null ? title : ("공지 #" + no_id), null, "공지 삭제");
        }
        return result;
    }
}
