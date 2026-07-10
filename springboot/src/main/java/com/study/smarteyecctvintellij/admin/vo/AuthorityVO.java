package com.study.smarteyecctvintellij.admin.vo;

import lombok.Data;
import lombok.NoArgsConstructor;

// @AllArgsConstructor 금지 — Jackson3 생성자 바인딩 시 요청에 없는 primitive 필드(au_id 등)가 null 취급되어 400 발생
@Data
@NoArgsConstructor
public class AuthorityVO {
    private int au_id;
    private String au_role;
    private int au_camera_sel;
    private int au_event_sel;
    private int au_camera_setting;
    private int au_ai_analyze_setting;
    private int au_user_management;
    private int au_system_setting;
    private int au_ai_video_analysis;
    private String au_reg;
}
