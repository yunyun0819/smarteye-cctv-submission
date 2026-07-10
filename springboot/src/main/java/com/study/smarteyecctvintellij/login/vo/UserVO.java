package com.study.smarteyecctvintellij.login.vo;

import lombok.Data;
import java.time.LocalDateTime;

@Data
public class UserVO {
    private Long uId;
    private String uAccountType;
    private String uEmail;
    private String uPassword;
    private String uNickname;
    private String uCompanyName;
    private String uEmployeeId;
    private String uProfileImageUrl;
    private String uProvider;
    private String uProviderId;
    private Boolean uIsEmailVerified;
    private Integer uFailedLoginAttempts;
    private LocalDateTime uLockedUntil;
    private String uRole;
    private String uStatus;
    private LocalDateTime uCreatedAt;
    private LocalDateTime uUpdatedAt;
    private LocalDateTime uDeletedAt;
}
