/** POST /api/faces 요청 body */
package com.study.smarteyecctvintellij.camera.face.vo;

import lombok.Data;

@Data
public class RegisteredFaceRequest {
    private String personName;
    private String imageBase64; // data:image/...;base64,... 또는 순수 base64
}
