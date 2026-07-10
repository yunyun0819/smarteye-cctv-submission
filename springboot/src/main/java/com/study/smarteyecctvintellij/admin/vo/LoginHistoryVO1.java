package com.study.smarteyecctvintellij.admin.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class LoginHistoryVO1 {
    private long lh_id;
    private long u_id;
    private String lh_attempt_email;
    private String lh_login_type;
    private String lh_status;
    private String lh_ip_address;
    private String lh_created_at;
}
