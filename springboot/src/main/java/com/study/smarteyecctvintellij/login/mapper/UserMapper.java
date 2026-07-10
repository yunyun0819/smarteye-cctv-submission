package com.study.smarteyecctvintellij.login.mapper;

import com.study.smarteyecctvintellij.login.vo.LoginHistoryVO;
import com.study.smarteyecctvintellij.login.vo.UserVO;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface UserMapper {
    /**
     * 이메일로 사용자 정보를 조회합니다.
     * @param uEmail 사용자 이메일
     * @return UserVO 객체
     */
    UserVO selectUserByEmail(String uEmail);

    /**
     * 로그인 성공/실패 이력을 저장합니다.
     * @param history LoginHistoryVO 객체
     */
    void insertLoginHistory(LoginHistoryVO history);
}
