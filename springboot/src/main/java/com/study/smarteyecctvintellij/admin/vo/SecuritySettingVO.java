package com.study.smarteyecctvintellij.admin.vo;

import lombok.Data;
import lombok.NoArgsConstructor;

// @AllArgsConstructor 금지 — Jackson3 생성자 바인딩 시 요청에 없는 primitive 필드(ss_id 등)가 null 취급되어 400 발생
@Data
@NoArgsConstructor
public class SecuritySettingVO {
    private int ss_id;
    private String ss_name;
    private String ss_val;
    private String ss_reg;
}
