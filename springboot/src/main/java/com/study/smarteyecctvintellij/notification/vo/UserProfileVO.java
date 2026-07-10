package com.study.smarteyecctvintellij.notification.vo;

import lombok.Data;

@Data
public class UserProfileVO {
    private Long userId;
    private String email;
    private String nickname;
    private String profileImageUrl;
    private String company;
    private String phone;
}
