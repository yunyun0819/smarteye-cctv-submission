package com.study.smarteyecctvintellij.admin.vo;

import lombok.Data;
import lombok.NoArgsConstructor;

// @AllArgsConstructor 금지 — Jackson3(Spring Boot 4)가 전체 필드 생성자로 바인딩을 시도해
// 요청 JSON에 없는 primitive 필드(t_id 등)를 null 취급 → 400 발생. 기본 생성자 + setter 방식 유지.
@Data
@NoArgsConstructor
public class TermsVO {
    private int t_id;
    private String t_title;
    private String t_type;
    private String t_context;
    private String t_reg;
    private String t_upreg;
    private String t_version;
    private boolean t_upload;
    private int t_req; // 필수 동의 여부 : 1(필수) / 0(선택)
}
