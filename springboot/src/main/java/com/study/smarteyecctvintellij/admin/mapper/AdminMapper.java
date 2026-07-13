package com.study.smarteyecctvintellij.admin.mapper;

import com.study.smarteyecctvintellij.admin.vo.*;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface AdminMapper {

    // 사용자 관리
    List<UsersVO> getUserList();
    UsersVO getUserDetail(String u_email);
    UsersVO getUserById(long u_id);
    String getCompanyName(long cmp_id);
    int addUser(UsersVO uvo);
    int updateUserRole(@Param("vo") UsersVO uvo, @Param("now") LocalDateTime now);
    int updateUserPlan(@Param("u_email") String u_email, @Param("u_plan") String u_plan, @Param("now") LocalDateTime now);
    int toggleUserLock(@Param("u_email") String u_email, @Param("now") LocalDateTime now, @Param("lockUntil") LocalDateTime lockUntil);
    int deleteUser(@Param("u_email") String u_email, @Param("now") LocalDateTime now);

    // 회사 관리
    List<CompanyVO> getCompanyList();
    CompanyVO getCompanyBasicInfo(long cmp_id);
    List<UsersVO> getCompanyUsers(long cmp_id);
    int addCompany(@Param("vo") CompanyVO cvo, @Param("now") LocalDateTime now);
    int countUserByEmail(String u_email);
    int countCompanyByEmail(String cmp_email);
    int countCompanyByBusinessNumber(String cmp_business_number);
    int addCompanyEmployee(UsersVO uvo);
    int approveCompany(long cmp_id);
    int applyCompanyLock(@Param("cmp_id") long cmp_id, @Param("lock") boolean lock, @Param("now") LocalDateTime now, @Param("lockUntil") LocalDateTime lockUntil);
    int updateCompanyLockStatus(@Param("cmp_id") long cmp_id, @Param("lock") boolean lock);
    int deleteCompany(long cmp_id);
    int deleteCompanyUsers(@Param("cmp_id") long cmp_id, @Param("now") LocalDateTime now);
    int changeCompanyPlanCompany(@Param("cmp_id") long cmp_id, @Param("cmp_plan") String cmp_plan);
    int changeCompanyPlanUser(@Param("cmp_id") long cmp_id, @Param("cmp_plan") String cmp_plan, @Param("now") LocalDateTime now);

    // 로그인 이력
    List<LoginHistoryVO1> getLoginHistory();
    List<LoginHistoryVO1> getLoginHistoryByUser(String u_email);

    // 감사 로그
    List<AuditLogVO> getAuditLog();
    List<AuditLogVO> getAuditLogByUser(String u_email);
    int addAuditLog(@Param("vo") AuditLogVO alvo, @Param("now") LocalDateTime now);

    // 권한 관리
    List<AuthorityVO> getAuthority();
    int updateAuthority(AuthorityVO auvo);

    // 보안 설정
    List<SecuritySettingVO> getSecuritySettings();
    int updateSecuritySetting(@Param("vo") SecuritySettingVO ssvo, @Param("now") LocalDateTime now);
    int addSecuritySetting(@Param("vo") SecuritySettingVO ssvo, @Param("now") LocalDateTime now);
    int deleteSecuritySetting(int ss_id);

    // 약관 관리
    List<TermsVO> getTermsList();
    TermsVO getTermDetail(int t_id);
    int addTerm(@Param("vo") TermsVO tvo, @Param("now") LocalDateTime now);
    int updateTerm(@Param("vo") TermsVO tvo, @Param("now") LocalDateTime now);
    int publishTerm(@Param("t_id") int t_id, @Param("now") LocalDateTime now);
    int deleteTerm(int t_id);

    // 관리자 계정 관리
    List<UsersVO> getAdminList();
    int addAdmin(UsersVO uvo);
    int toggleAdminLock(@Param("u_email") String u_email, @Param("now") LocalDateTime now, @Param("lockUntil") LocalDateTime lockUntil);
    int deleteAdmin(@Param("u_email") String u_email, @Param("now") LocalDateTime now);

    // Q&A 관리
    List<QnaVO> getQnAList();
    QnaVO getQnADetail(int qa_id);
    int saveQnAAnswer(@Param("vo") QnaVO qavo, @Param("now") LocalDateTime now);

    // 공지 관리
    List<NoticeVO> getNoticeList();
    String getNoticeTitle(int no_id);
    int addNotice(@Param("vo") NoticeVO novo, @Param("now") LocalDateTime now);
    int saveNotice(NoticeVO novo);
    int updateNotice(@Param("vo") NoticeVO novo, @Param("now") LocalDateTime now);
    int toggleNoticeTop(@Param("no_id") int no_id, @Param("no_top") boolean no_top);
    int deleteNotice(int no_id);
}
