package com.study.smarteyecctvintellij.admin.vo;

import lombok.Data;
import lombok.NoArgsConstructor;

// @AllArgsConstructor 금지 — Jackson3 생성자 바인딩 시 요청에 없는 필드가 null 취급되어 400 발생
@Data
@NoArgsConstructor
public class CompanyVO {
    private Long cmp_id;
    private String cmp_name;
    private String cmp_created_at;
    private String cmp_business_number;
    private String cmp_email;
    private String cmp_password;
    private String cmp_status;
    private String cmp_plan;
}
