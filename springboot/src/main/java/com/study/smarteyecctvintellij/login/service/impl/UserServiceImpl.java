package com.study.smarteyecctvintellij.login.service.impl;

import com.study.smarteyecctvintellij.login.mapper.UserMapper;
import com.study.smarteyecctvintellij.login.service.UserService;
import com.study.smarteyecctvintellij.login.vo.LoginHistoryVO;
import com.study.smarteyecctvintellij.login.vo.UserVO;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

    private final UserMapper userMapper;
    // 비밀번호 암호화를 위해 BCryptPasswordEncoder를 사용합니다.
    // 이 Bean은 별도의 설정 파일(@Configuration)에 등록되어 있어야 합니다.
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @Override
    public String login(UserVO loginRequest, String ipAddress) {
        // 1. 이메일로 사용자 정보 조회
        UserVO userFromDB = userMapper.selectUserByEmail(loginRequest.getUEmail());

        // 2. 사용자 존재 여부 및 비밀번호 검증
        if (userFromDB == null || !passwordEncoder.matches(loginRequest.getUPassword(), userFromDB.getUPassword())) {
            // 로그인 실패 이력 저장
            Long userId = (userFromDB != null) ? userFromDB.getUId() : null;
            insertLoginHistory(userId, loginRequest.getUEmail(), ipAddress, "FAIL");
            throw new IllegalArgumentException("이메일 또는 비밀번호가 일치하지 않습니다.");
        }

        // 3. 로그인 성공 처리
        // 로그인 성공 이력 저장
        insertLoginHistory(userFromDB.getUId(), userFromDB.getUEmail(), ipAddress, "SUCCESS");

        // 4. JWT 토큰 생성 (현재는 간단한 문자열로 대체)
        // TODO: 실제 JWT 라이브러리를 사용하여 토큰 생성 로직 구현 필요
        String token = "dummy-jwt-token-for-" + userFromDB.getUEmail();

        return token;
    }

    private void insertLoginHistory(Long userId, String email, String ipAddress, String status) {
        LoginHistoryVO history = LoginHistoryVO.builder()
                .uId(userId)
                .lhAttemptEmail(email)
                .lhLoginType("LOCAL") // 일반 로그인
                .lhStatus(status)
                .lhIpAddress(ipAddress)
                .lhCreatedAt(LocalDateTime.now())
                .build();
        userMapper.insertLoginHistory(history);
    }
}
