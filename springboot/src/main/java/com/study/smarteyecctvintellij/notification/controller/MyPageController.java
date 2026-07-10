package com.study.smarteyecctvintellij.notification.controller;

import com.study.smarteyecctvintellij.common.vo.DataVO;
import com.study.smarteyecctvintellij.notification.mapper.NotificationMapper;
import com.study.smarteyecctvintellij.notification.service.MyPageService;
import com.study.smarteyecctvintellij.notification.vo.AccountWithdrawRequest;
import com.study.smarteyecctvintellij.notification.vo.PasswordChangeRequest;
import com.study.smarteyecctvintellij.notification.vo.UserProfileVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.SocketTimeoutException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * 마이페이지 전용 API 컨트롤러
 * 알림/마이페이지 담당 파트에서 관리
 */
@Slf4j
@RestController
@RequestMapping("/api/mypage")
@RequiredArgsConstructor
public class MyPageController {

    private final NotificationMapper notificationMapper;
    private final MyPageService myPageService;
    private final RestTemplate restTemplate;
    private final PasswordEncoder passwordEncoder;

    @Value("${ai.server-url}")
    private String aiServerUrl;

    @Value("${app.upload.profile-dir:uploads/profile}")
    private String profileUploadDir;

    private static final long MAX_PROFILE_IMAGE_SIZE = 5L * 1024 * 1024; // 5MB
    private static final Set<String> ALLOWED_IMAGE_TYPES = Set.of("image/jpeg", "image/png", "image/webp", "image/gif");
    // uploadProfileImage가 반환하는 URL 접두사 - 이 접두사로 시작하는 이미지만 교체 시 파일 정리 대상
    private static final String PROFILE_IMAGE_URL_PREFIX = "/uploads/profile/";

    // 프론트(AccountEditModal.jsx)와 동일한 형식 검증 - 프론트 검증은 우회 가능하므로 서버에서도 동일 규칙 적용
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    // 0으로 시작 + 지역/이동통신 식별번호(1~2자리) + 국번(3~4자리) + 번호(4자리), 하이픈은 선택
    // 기존 "^[0-9-]{9,13}$"는 숫자 없이 하이픈만으로 구성된 값도 통과시키는 허점이 있었음
    private static final Pattern PHONE_PATTERN = Pattern.compile("^0\\d{1,2}-?\\d{3,4}-?\\d{4}$");
    private static final int MIN_PASSWORD_LENGTH = 8;
    private static final int MAX_NICKNAME_LENGTH = 30;

    private String getUserId() {
        return (String) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    /**
     * GET /api/mypage/storage-days
     * 사용자 카메라의 평균 영상 보관일수 (camera_configs 기반)
     * 응답: { success, message, data: 30 }
     */
    @GetMapping("/storage-days")
    public ResponseEntity<DataVO> getStorageDays() {
        String userId = getUserId();
        Integer days = notificationMapper.selectAvgStorageTime(userId);
        return ResponseEntity.ok(new DataVO(true, "영상 보관일수 조회 성공", days));
    }

    /**
     * GET /api/mypage/weekly-events
     * 최근 7일 일자별 이벤트 발생 건수 (구독 현황 카드 그래프용)
     * 응답: { success, message, data: [ { date: "2026-06-26", count: 15 }, ... ] }
     * 이벤트가 없는 날짜는 행이 없음 — 프론트에서 0으로 채움
     */
    @GetMapping("/weekly-events")
    public ResponseEntity<DataVO> getWeeklyEvents() {
        String userId = getUserId();
        List<Map<String, Object>> counts = notificationMapper.selectWeeklyEventCounts(userId);
        return ResponseEntity.ok(new DataVO(true, "주간 이벤트 발생 건수 조회 성공", counts));
    }

    /**
     * GET /api/mypage/ai-status
     * Python AI 서버 상태 프록시 (모델 로드 여부, GPU, 활성 카메라)
     * 응답: { success, message, data: { ai_server, device, models, gpu, active_cameras } }
     * ai_server 값: online / offline(서버 다운) / unstable(응답 지연·네트워크 불안정) / maintenance(서버는 응답하나 오류)
     */
    @GetMapping("/ai-status")
    public ResponseEntity<DataVO> getAiStatus() {
        try {
            Map<?, ?> result = restTemplate.getForObject(aiServerUrl + "/status", Map.class);
            return ResponseEntity.ok(new DataVO(true, "AI 서버 상태 조회 성공", result));
        } catch (ResourceAccessException e) {
            boolean timedOut = e.getCause() instanceof SocketTimeoutException;
            String status = timedOut ? "unstable" : "offline";
            log.warn("AI 서버 연결 실패 ({}): {}", status, e.getMessage());
            return ResponseEntity.ok(new DataVO(false,
                    timedOut ? "AI 서버 응답 지연 (네트워크 연결 불안정)" : "AI 서버 오프라인",
                    Map.of("ai_server", status)));
        } catch (HttpStatusCodeException e) {
            log.warn("AI 서버 오류 응답: {}", e.getMessage());
            return ResponseEntity.ok(new DataVO(false, "AI 서버 점검 중", Map.of("ai_server", "maintenance")));
        } catch (Exception e) {
            log.warn("AI 서버 상태 조회 실패: {}", e.getMessage());
            return ResponseEntity.ok(new DataVO(false, "AI 서버 오프라인", Map.of("ai_server", "offline")));
        }
    }

    /**
     * GET /api/mypage/login-history
     * 최근 로그인 이력 - login/ 패키지가 로그인 시도마다 이미 기록해 둔 login_history를 조회만 함
     * User-Agent·GeoIP는 수집하지 않아 브라우저/OS/접속지역 없이 일시·IP·성공여부만 응답
     * 응답: { success, message, data: [ { id, loginType, status, ipAddress, createdAt }, ... ] }
     */
    @GetMapping("/login-history")
    public ResponseEntity<DataVO> getLoginHistory() {
        Long userId = Long.parseLong(getUserId());
        List<Map<String, Object>> history = notificationMapper.selectLoginHistory(userId, 10);
        return ResponseEntity.ok(new DataVO(true, "로그인 이력 조회 성공", history));
    }

    /**
     * GET /api/mypage/profile
     * 계정 정보 조회 (닉네임/이메일/프로필이미지 — 비밀번호 제외)
     */
    @GetMapping("/profile")
    public ResponseEntity<DataVO> getProfile() {
        Long userId = Long.parseLong(getUserId());
        UserProfileVO profile = notificationMapper.selectUserProfile(userId);
        return ResponseEntity.ok(new DataVO(true, "계정 정보 조회 성공", profile));
    }

    /**
     * POST /api/mypage/profile-image
     * 프로필 이미지 파일 업로드 — 디스크에 저장 후 URL만 반환 (DB 반영은 PUT /profile에서)
     * 응답: { success, message, data: "/uploads/profile/{userId}_{uuid}.jpg" }
     */
    @PostMapping("/profile-image")
    public ResponseEntity<DataVO> uploadProfileImage(@RequestParam("file") MultipartFile file) {
        Long userId = Long.parseLong(getUserId());

        if (file.isEmpty()) {
            return ResponseEntity.ok(new DataVO(false, "파일이 비어 있습니다.", null));
        }
        if (file.getSize() > MAX_PROFILE_IMAGE_SIZE) {
            return ResponseEntity.ok(new DataVO(false, "이미지 용량은 5MB 이하여야 합니다.", null));
        }
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_IMAGE_TYPES.contains(contentType)) {
            return ResponseEntity.ok(new DataVO(false, "JPG, PNG, WEBP, GIF 이미지만 업로드할 수 있습니다.", null));
        }

        String ext = switch (contentType) {
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            case "image/gif" -> ".gif";
            default -> ".jpg";
        };
        String filename = userId + "_" + UUID.randomUUID() + ext;

        try {
            Path dir = Paths.get(profileUploadDir);
            Files.createDirectories(dir);
            file.transferTo(dir.resolve(filename));
        } catch (IOException e) {
            log.error("프로필 이미지 저장 실패: {}", e.getMessage());
            return ResponseEntity.ok(new DataVO(false, "이미지 업로드에 실패했습니다.", null));
        }

        return ResponseEntity.ok(new DataVO(true, "이미지 업로드 성공", PROFILE_IMAGE_URL_PREFIX + filename));
    }

    /**
     * PUT /api/mypage/profile
     * 계정 정보 수정 (닉네임/이메일/프로필이미지 URL)
     * 이메일은 users.u_email UNIQUE 제약 위반 시 DuplicateKeyException으로 감지
     * 이메일 변경 시 이메일 기준으로 연결된 1:1 문의·개인 메세지도 함께 이관 (MyPageService)
     * 닉네임/이메일/전화번호 형식은 프론트(AccountEditModal.jsx)에서도 검증하지만,
     * API 직접 호출로 우회 가능하므로 서버에서도 동일 규칙으로 재검증한다.
     */
    @PutMapping("/profile")
    public ResponseEntity<DataVO> updateProfile(@RequestBody UserProfileVO request) {
        if (request.getNickname() == null || request.getNickname().isBlank()) {
            return ResponseEntity.ok(new DataVO(false, "이름을 입력해주세요.", null));
        }
        if (request.getNickname().trim().length() > MAX_NICKNAME_LENGTH) {
            return ResponseEntity.ok(new DataVO(false, "이름은 " + MAX_NICKNAME_LENGTH + "자 이내로 입력해주세요.", null));
        }
        if (request.getEmail() == null || !EMAIL_PATTERN.matcher(request.getEmail().trim()).matches()) {
            return ResponseEntity.ok(new DataVO(false, "올바른 이메일 형식이 아닙니다.", null));
        }
        if (request.getPhone() != null && !request.getPhone().isBlank()
                && !PHONE_PATTERN.matcher(request.getPhone().trim()).matches()) {
            return ResponseEntity.ok(new DataVO(false, "올바른 휴대폰 번호 형식이 아닙니다. (예: 010-1234-5678)", null));
        }

        Long userId = Long.parseLong(getUserId());
        request.setUserId(userId);
        UserProfileVO previous;
        try {
            previous = myPageService.updateProfile(request);
        } catch (DuplicateKeyException e) {
            return ResponseEntity.ok(new DataVO(false, "이미 사용 중인 이메일입니다.", null));
        }
        deleteReplacedProfileImage(previous, request.getProfileImageUrl());
        return ResponseEntity.ok(new DataVO(true, "계정 정보가 수정되었습니다.", null));
    }

    /**
     * 프로필 이미지가 다른 값으로 교체(또는 제거)됐으면 이전 업로드 파일을 디스크에서 삭제한다.
     * 삭제하지 않으면 사진을 바꿀 때마다 고아 파일이 누적된다. 외부 URL(소셜 프로필 등)은 건드리지 않는다.
     */
    private void deleteReplacedProfileImage(UserProfileVO previous, String newImageUrl) {
        String oldUrl = previous != null ? previous.getProfileImageUrl() : null;
        if (oldUrl == null || oldUrl.equals(newImageUrl) || !oldUrl.startsWith(PROFILE_IMAGE_URL_PREFIX)) {
            return;
        }
        String filename = oldUrl.substring(PROFILE_IMAGE_URL_PREFIX.length());
        // DB 값이 오염됐어도 업로드 폴더 밖 파일은 절대 지우지 않도록 파일명만 허용
        if (filename.contains("/") || filename.contains("\\") || filename.contains("..")) {
            log.warn("이전 프로필 이미지 URL이 예상 형식이 아니라 삭제 생략: {}", oldUrl);
            return;
        }
        try {
            Files.deleteIfExists(Paths.get(profileUploadDir).resolve(filename));
        } catch (IOException e) {
            // 파일 정리는 부가 작업이라 실패해도 프로필 수정 자체는 성공으로 유지
            log.warn("이전 프로필 이미지 삭제 실패: {} ({})", oldUrl, e.getMessage());
        }
    }

    /**
     * PUT /api/mypage/password
     * 비밀번호 변경 — 현재 비밀번호 확인(BCrypt) 후 새 비밀번호로 교체
     * 새 비밀번호 최소 길이는 프론트(AccountEditModal.jsx)에서도 검증하지만 API 직접 호출 우회를 막기 위해 서버에서도 재검증
     */
    @PutMapping("/password")
    public ResponseEntity<DataVO> updatePassword(@RequestBody PasswordChangeRequest request) {
        if (request.getCurrentPassword() == null || request.getCurrentPassword().isBlank()) {
            return ResponseEntity.ok(new DataVO(false, "현재 비밀번호를 입력해주세요.", null));
        }
        if (request.getNewPassword() == null || request.getNewPassword().length() < MIN_PASSWORD_LENGTH) {
            return ResponseEntity.ok(new DataVO(false, "새 비밀번호는 8자 이상이어야 합니다.", null));
        }

        Long userId = Long.parseLong(getUserId());
        String currentHash = notificationMapper.selectPasswordHash(userId);
        if (currentHash == null || !passwordEncoder.matches(request.getCurrentPassword(), currentHash)) {
            return ResponseEntity.ok(new DataVO(false, "현재 비밀번호가 일치하지 않습니다.", null));
        }
        String newHash = passwordEncoder.encode(request.getNewPassword());
        notificationMapper.updatePassword(userId, newHash);
        return ResponseEntity.ok(new DataVO(true, "비밀번호가 변경되었습니다.", null));
    }

    /**
     * DELETE /api/mypage/account
     * 회원 탈퇴 - 실제 행 삭제가 아닌 users.u_status를 'WITHDRAWN'으로 변경 (u_deleted_at 기록)
     * 로그인 차단 등 상태값을 근거로 한 접근 제어는 이 저장소 범위 밖(로그인 처리가 별도 서비스)이라 반영되지 않음
     * 비밀번호 재확인(BCrypt) 후에만 처리 - 세션 탈취/자리 비움 상태에서의 실수·악의적 탈퇴 방지
     */
    @DeleteMapping("/account")
    public ResponseEntity<DataVO> withdrawAccount(@RequestBody(required = false) AccountWithdrawRequest request) {
        String password = request != null ? request.getPassword() : null;
        if (password == null || password.isBlank()) {
            return ResponseEntity.ok(new DataVO(false, "비밀번호를 입력해주세요.", null));
        }

        Long userId = Long.parseLong(getUserId());
        String currentHash = notificationMapper.selectPasswordHash(userId);
        if (currentHash == null || !passwordEncoder.matches(password, currentHash)) {
            return ResponseEntity.ok(new DataVO(false, "비밀번호가 일치하지 않습니다.", null));
        }

        notificationMapper.withdrawUser(userId);
        log.info("회원 탈퇴 처리 - userId: {}", userId);
        return ResponseEntity.ok(new DataVO(true, "탈퇴 처리가 완료되었습니다.", null));
    }
}
