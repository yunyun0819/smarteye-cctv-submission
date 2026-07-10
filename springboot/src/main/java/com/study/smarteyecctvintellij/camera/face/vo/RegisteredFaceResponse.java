/** GET /api/faces 응답 항목. embedding은 내려주지 않는다(용량/불필요). */
package com.study.smarteyecctvintellij.camera.face.vo;

import lombok.Data;

@Data
public class RegisteredFaceResponse {
    private Long id;
    private String personName;
    private String image;   // 썸네일 표시용 base64 data URL
    private String status;  // PENDING(임베딩 계산 대기) | READY | FAILED
    private String error;   // FAILED 사유 (예: 얼굴 미검출)
    private String addedDate;
}
