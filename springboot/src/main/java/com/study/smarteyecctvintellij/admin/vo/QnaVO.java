package com.study.smarteyecctvintellij.admin.vo;

import lombok.Data;
import lombok.NoArgsConstructor;

// @AllArgsConstructor 금지 — Jackson3 생성자 바인딩 시 요청에 없는 primitive 필드(qa_id 등)가 null 취급되어 400 발생
@Data
@NoArgsConstructor
public class QnaVO {
    private int qa_id;
    private String u_email;
    private String qa_title;
    private String qa_category;
    private String qa_inquiry;
    private String qa_qreg;
    private String qa_result;
    private String qa_answer;
    private String qa_areg;
}
