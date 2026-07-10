package com.study.smarteyecctvintellij.admin.vo;

import lombok.Data;
import lombok.NoArgsConstructor;

// @AllArgsConstructor 금지 — Jackson3 생성자 바인딩 시 요청에 없는 primitive 필드(al_id 등)가 null 취급되어 400 발생
@Data
@NoArgsConstructor
public class AuditLogVO {
    private int al_id;
    private String al_reg;
    private String al_source;
    private String al_source_email;
    private String al_source_role;
    private String al_type;
    private String al_target;
    private String al_target_email;
    private String al_context;
}
