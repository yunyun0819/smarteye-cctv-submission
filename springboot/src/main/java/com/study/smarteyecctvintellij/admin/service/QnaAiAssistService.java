package com.study.smarteyecctvintellij.admin.service;

import com.study.smarteyecctvintellij.admin.vo.QnaAiDraftVO;
import com.study.smarteyecctvintellij.admin.vo.QnaVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

/**
 * Q&A 답변 보조 AI — smarteye-cctv-fastapi POST /qna/suggest-answer 호출.
 * 모델 미로드 등으로 호출 실패 시 null을 반환해 컨트롤러가 "AI 초안 생성 실패"로 응답하게 한다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class QnaAiAssistService {

    private final RestTemplate restTemplate;

    @Value("${ai.server-url}")
    private String aiServerUrl;

    public QnaAiDraftVO getDraft(QnaVO qna, String modelSource) {
        try {
            Map<String, Object> request = Map.of(
                    "qa_title", qna.getQa_title() != null ? qna.getQa_title() : "",
                    "qa_category", qna.getQa_category() != null ? qna.getQa_category() : "",
                    "qa_inquiry", qna.getQa_inquiry() != null ? qna.getQa_inquiry() : "",
                    "model_source", modelSource != null ? modelSource : "local"
            );
            return restTemplate.postForObject(aiServerUrl + "/qna/suggest-answer", request, QnaAiDraftVO.class);
        } catch (Exception e) {
            log.warn("Q&A AI 답변 보조 서버 호출 실패: {}", e.getMessage());
            return null;
        }
    }
}
