package com.study.smarteyecctvintellij.notification.mapper;

import com.study.smarteyecctvintellij.notification.vo.NotificationVO;
import com.study.smarteyecctvintellij.notification.vo.UserProfileVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface NotificationMapper {

    // 유저의 전체 알림 목록 조회 (최신순)
    List<NotificationVO> selectNotificationsByUserId(Long userId);

    // 유저의 알림 목록 페이지 조회 (미확인 우선 정렬 + limit/offset) - 알림 드롭다운(limit=10)과 전체 목록 페이지(limit=20)에서 공용으로 사용
    List<NotificationVO> selectNotificationsByUserIdPaged(@Param("userId") Long userId,
                                                            @Param("limit") int limit,
                                                            @Param("offset") int offset);

    // 유저의 전체 알림 개수 (전체 목록 페이지 페이지네이션용)
    int countAllByUserId(Long userId);

    // 전체 목록 페이지 - 검색어(제목·내용 부분일치)·기간(생성일시 범위)·카테고리 필터를 적용한 페이지 조회
    // search/dateFrom/dateTo/category는 모두 선택값(null 허용) - null이면 해당 조건 없이 조회
    // category는 NotificationModal.jsx의 classifyCategory()가 반환하는 값과 동일
    // (all은 프론트에서 필터 자체를 생략 - emergency/intrusion/vehicle/fire/system)
    List<NotificationVO> selectNotificationsByUserIdPagedFiltered(@Param("userId") Long userId,
                                                                    @Param("limit") int limit,
                                                                    @Param("offset") int offset,
                                                                    @Param("search") String search,
                                                                    @Param("dateFrom") LocalDateTime dateFrom,
                                                                    @Param("dateTo") LocalDateTime dateTo,
                                                                    @Param("category") String category);

    // 위 필터 조건에 매칭되는 전체 개수 (페이지네이션용)
    int countAllByUserIdFiltered(@Param("userId") Long userId,
                                  @Param("search") String search,
                                  @Param("dateFrom") LocalDateTime dateFrom,
                                  @Param("dateTo") LocalDateTime dateTo,
                                  @Param("category") String category);

    // 안읽은 알림 개수 조회
    int countUnread(Long userId);

    // 관리자 전용 - 안읽은 알림 개수 중 지정한 타입(NEW_QNA_INQUIRY 등 adminOnly 타입)만 집계
    // (관리자 계정이 카메라 소유자도 겸하고 있을 때 감지 알림까지 배지 수에 섞이지 않도록)
    int countUnreadByTypes(@Param("userId") Long userId, @Param("types") java.util.List<String> types);

    // 지도 "이벤트 위치 표시" 전용 - 안읽음 우선이 아닌 순수 최신순, 카메라가 연결된 것만 (좌표 매핑 불가한 항목 제외)
    // since 이후 발생한 것만 대상으로 해서, 알림이 뜸한 계정에서 며칠 지난 이벤트가 계속 지도에 표시되는 것을 방지
    List<NotificationVO> selectRecentWithCameraByUserId(@Param("userId") Long userId, @Param("limit") int limit,
                                                          @Param("since") LocalDateTime since);

    // 알림 읽음 처리 (본인 소유만 - u_id 불일치 시 0건 갱신)
    int updateRead(@Param("notificationId") Long notificationId, @Param("userId") Long userId);

    // 알림 전체 읽음 처리
    int updateAllRead(Long userId);

    // 알림 저장 (AI 필터 통과 후)
    int insertNotification(NotificationVO vo);

    // 동일 카메라·동일 알림유형이 시간 윈도우 내에 이미 발송된 알림 목록 (중복 알림 억제 + 카운트 증가용)
    List<NotificationVO> selectRecentByTypeAndCamera(@Param("cameraId") Long cameraId,
                                                       @Param("notificationType") String notificationType,
                                                       @Param("since") LocalDateTime since);

    // 중복 재감지 발생 시 기존 알림의 발생 횟수 +1
    int incrementDuplicateCount(Long notificationId);

    // 최근 1시간 동일 카메라·동일 알림유형 발생 횟수 (AI 중요도 분류용 frequency1h)
    int countNotificationsInLastHour(@Param("cameraId") Long cameraId,
                                      @Param("notificationType") String notificationType,
                                      @Param("since") LocalDateTime since);

    // 알림 상세 모달용 - 카메라명·위치 조회 (name/location 키를 가진 Map)
    java.util.Map<String, Object> selectCameraNameLocation(Long cameraId);

    // 테스트 알림용 - 사용자 소유 카메라 중 하나의 ID 조회 (샘플 카메라명/위치 표시용, camera.u_id는 String 컬럼)
    Long selectFirstCameraId(String userId);

    // 오늘 알림 건수
    int countToday(Long userId);

    // 오늘 위험도별 건수
    java.util.Map<String, Object> countTodayByPriority(Long userId);

    // 이번 달 알림 건수
    int countMonthly(Long userId);

    // 알림 단건 삭제 (본인 소유만 - u_id 불일치 시 0건 삭제)
    int deleteNotification(@Param("notificationId") Long notificationId, @Param("userId") Long userId);

    // 마이페이지 - 사용자 카메라의 평균 영상 보관일수
    Integer selectAvgStorageTime(String userId);

    // 마이페이지 - 최근 7일 일자별 이벤트 발생 건수
    List<java.util.Map<String, Object>> selectWeeklyEventCounts(String userId);

    // 마이페이지 - 계정 정보 조회 (닉네임/이메일/프로필이미지, 비밀번호 제외)
    UserProfileVO selectUserProfile(Long userId);

    // 마이페이지 - 계정 정보 수정
    int updateUserProfile(UserProfileVO vo);

    // 마이페이지 - 현재 비밀번호 해시 조회 (변경 전 확인용)
    String selectPasswordHash(Long userId);

    // 마이페이지 - 비밀번호 변경
    int updatePassword(@Param("userId") Long userId, @Param("passwordHash") String passwordHash);

    // 마이페이지 - 회원 탈퇴 (실제 삭제 아님, u_status='WITHDRAWN' + u_deleted_at 기록)
    int withdrawUser(Long userId);

    // 관리자 여부 조회 (알림 설정에서 관리자 전용 알림 타입 노출 여부 판단용)
    Boolean selectIsAdmin(Long userId);

    // ── 관리자 알림 피드 (users/audit_log 스냅샷 조회 - 별도 트리거 없이 기존 계정 데이터만 읽음) ──

    // 최근 신규 회원 가입 (id/name/email/ts)
    List<java.util.Map<String, Object>> selectAdminSignupEvents(@Param("limit") int limit);

    // 최근 회원 탈퇴 (id/name/email/ts)
    List<java.util.Map<String, Object>> selectAdminWithdrawalEvents(@Param("limit") int limit);

    // 최근 계정 잠금 처리 (id/name/email/context/ts) - audit_log al_type='LOCK'
    List<java.util.Map<String, Object>> selectAdminLockEvents(@Param("limit") int limit);

    // 최근 관리자 권한(역할) 변경 (id/name/email/context/ts) - audit_log al_context가 "역할 변경"으로 시작하는 행
    List<java.util.Map<String, Object>> selectAdminRoleChangeEvents(@Param("limit") int limit);

    // 마이페이지 - 최근 로그인 이력 (login/ 패키지의 UserServiceImpl이 로그인 성공/실패 시 이미 기록해 둔
    // login_history 테이블을 조회만 함 - 브라우저/OS/접속지역은 User-Agent·GeoIP 미수집으로 조회 대상에서 제외)
    // (id, loginType, status, ipAddress, createdAt 키를 가진 Map, 최신순)
    List<java.util.Map<String, Object>> selectLoginHistory(@Param("userId") Long userId, @Param("limit") int limit);

    // event_log 중 아직 알림으로 변환되지 않은 이벤트 목록 (심각도 무관 - 정상/주의/경고/위험 모두 포함,
    // 실제 발송 여부는 EventSeverityNotificationService에서 위험도별 알림 설정으로 판단)
    // since 이후 감지된 이벤트만 조회해 알림 설정 OFF로 영원히 미전환 상태로 남는 오래된 이벤트가 매 폴링마다 재조회되는 것을 방지
    // (eventId, cameraId, userId, severity, title, message, imageUrl, detectedAt, isBlacklist 키를 가진 Map)
    List<java.util.Map<String, Object>> selectUnnotifiedSeverityEvents(@Param("since") java.time.LocalDateTime since);
}
