package com.study.smarteyecctvintellij.login.service;

import com.study.smarteyecctvintellij.login.vo.UserVO;

public interface UserService {
    /**
     * 사용자 로그인 처리
     * @param loginRequest 로그인 요청 정보 (이메일, 비밀번호)
     * @param ipAddress 접속 IP 주소
     * @return 로그인 성공 시 JWT 토큰, 실패 시 null
     */
    String login(UserVO loginRequest, String ipAddress);
}
