package com.study.smarteyecctvintellij.admin.service;

import com.study.smarteyecctvintellij.admin.vo.*;

import java.util.List;

public interface AdminService {

    // 사용자 관리
    List<UsersVO> getUserList();
    UsersVO getUserDetail(String u_email);
    int addUser(UsersVO uvo);
    int updateUserRole(UsersVO uvo);
    int updateUserPlan(UsersVO uvo);
    int toggleUserLock(String u_email);
    int deleteUser(String u_email);
    boolean isUserEmailAvailable(String u_email);

    // 회사 관리
    List<CompanyVO> getCompanyList();
    List<UsersVO> getCompanyUsers(long cmp_id);
    int addCompany(CompanyVO cvo);
    boolean isCompanyEmailAvailable(String cmp_email);
    boolean isCompanyBusinessNumberAvailable(String cmp_business_number);
    int approveCompany(long cmp_id);
    int toggleCompanyLock(long cmp_id);
    int deleteCompany(long cmp_id);
    int changeCompanyPlan(long cmp_id, String cmp_plan);

    // 로그인 이력
    List<LoginHistoryVO1> getLoginHistory();
    List<LoginHistoryVO1> getLoginHistoryByUser(String u_email);

    // 감사 로그
    List<AuditLogVO> getAuditLog();
    List<AuditLogVO> getAuditLogByUser(String u_email);
    int addAuditLog(AuditLogVO alvo);

    // 권한 관리
    List<AuthorityVO> getAuthority();
    int updateAuthority(List<AuthorityVO> auList);

    // 보안 설정
    List<SecuritySettingVO> getSecuritySettings();
    int updateSecuritySetting(SecuritySettingVO ssvo);
    int addSecuritySetting(SecuritySettingVO ssvo);
    int deleteSecuritySetting(int ss_id);

    // 약관 관리
    List<TermsVO> getTermsList();
    TermsVO getTermDetail(int t_id);
    int addTerm(TermsVO tvo);
    int updateTerm(TermsVO tvo);
    int publishTerm(int t_id);
    int deleteTerm(int t_id);

    // 관리자 계정 관리
    List<UsersVO> getAdminList();
    int addAdmin(UsersVO uvo);
    int toggleAdminLock(String u_email);
    int deleteAdmin(String u_email);

    // Q&A 관리
    List<QnaVO> getQnAList();
    QnaVO getQnADetail(int qa_id);
    int saveQnAAnswer(QnaVO qavo);
    QnaAiDraftVO getQnAAiDraft(int qa_id, String modelSource);

    // 공지 관리
    List<NoticeVO> getNoticeList();
    int addNotice(NoticeVO novo);
    int saveNotice(NoticeVO novo);
    int updateNotice(NoticeVO novo);
    int toggleNoticeTop(int no_id, boolean no_top);
    int deleteNotice(int no_id);
}
