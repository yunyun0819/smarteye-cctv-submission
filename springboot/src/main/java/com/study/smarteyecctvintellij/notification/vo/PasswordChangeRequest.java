package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;

@Data
public class PasswordChangeRequest {
    private String currentPassword;
    private String newPassword;
}
