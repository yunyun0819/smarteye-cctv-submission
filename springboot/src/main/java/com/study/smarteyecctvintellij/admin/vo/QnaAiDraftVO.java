package com.study.smarteyecctvintellij.admin.vo;

import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

// smarteye-cctv-fastapi POST /qna/suggest-answer 응답 그대로 매핑
@Data
@NoArgsConstructor
public class QnaAiDraftVO {
    private String draft;
    private List<Source> sources;
    private String modelName;

    @Data
    @NoArgsConstructor
    public static class Source {
        private String kind;
        private String title;
    }
}
