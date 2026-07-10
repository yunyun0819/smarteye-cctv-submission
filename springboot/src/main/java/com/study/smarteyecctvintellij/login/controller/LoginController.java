package com.study.smarteyecctvintellij.login.controller;

import com.study.smarteyecctvintellij.login.service.UserService;
import com.study.smarteyecctvintellij.login.vo.UserVO;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Collections;
import java.util.Map;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
public class LoginController {

    private final UserService userService;

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody UserVO loginRequest, HttpServletRequest request) {
        try {
            String ipAddress = request.getRemoteAddr();
            String token = userService.login(loginRequest, ipAddress);
            
            // 로그인 성공: JWT 토큰을 JSON 형태로 반환
            Map<String, String> response = Collections.singletonMap("token", token);
            return ResponseEntity.ok(response);

        } catch (IllegalArgumentException e) {
            // 로그인 실패: 401 Unauthorized 상태와 에러 메시지 반환
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(e.getMessage());
        } catch (Exception e) {
            // 그 외 서버 에러: 500 Internal Server Error 상태와 에러 메시지 반환
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("로그인 중 오류가 발생했습니다.");
        }
    }
}
