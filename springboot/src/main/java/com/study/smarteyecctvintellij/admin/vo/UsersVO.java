package com.study.smarteyecctvintellij.admin.vo;

import lombok.Data;
import lombok.NoArgsConstructor;

// @AllArgsConstructor 금지 — Jackson3 생성자 바인딩 시 요청에 없는 primitive 필드(u_id 등)가 null 취급되어 400 발생
@Data
@NoArgsConstructor
public class UsersVO {
    private long u_id;
    private String u_account_type;
    private String u_email;
    private String u_password;
    private String u_nickname;
    private String u_employee_id;
    private String u_profile_image_url;
    private String u_provider;
    private String u_provider_id;
    private int u_is_email_verified;
    private int u_failed_login_attempts;
    private String u_locked_until;
    private String u_role;             // DB에는 영어 대문자로 저장: MANAGER(관리자) / OPERATOR(운영자) / VIEWER(뷰어) / ADMIN(어드민)
    private String u_updated_at;
    private String u_status;
    private String u_deleted_at;
    private String u_plan;
    private String u_company;
    private long cmp_id;
    private String u_last_login_at;
    private int u_is_admin;

    private String c_name;  // 사용자 리스트에서 회사명 보기 위해 회사 테이블에서 가져와 넣음
}
