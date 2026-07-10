package com.study.smarteyecctvintellij.admin.vo;

import lombok.Data;
import lombok.NoArgsConstructor;

// @AllArgsConstructor 금지 — Jackson3 생성자 바인딩 시 요청에 없는 primitive 필드(no_id 등)가 null 취급되어 400 발생
@Data
@NoArgsConstructor
public class NoticeVO {
    private int no_id;
    private String no_type;
    private String no_target;
    private String u_email;
    private String no_name;
    private String no_title;
    private String no_context;
    private String no_reg;
    private String no_upreg;
    private String no_editreg;
    private boolean no_upload;
    private boolean no_chk;
    private boolean no_top;
}
