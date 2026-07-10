/** camera_registered_face 테이블 row. 임베딩(crf_embedding)은 FastAPI 워커가 채운다. */
package com.study.smarteyecctvintellij.camera.face.vo;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class RegisteredFaceVO {
    private Long crfId;
    private String uId;
    private String personName;
    private String image;      // base64 data URL (원본 사진)
    private String embedding;  // JSON float 배열 (FastAPI가 계산)
    private String status;     // PENDING | READY | FAILED
    private String error;
    private LocalDateTime addedAt;
}
