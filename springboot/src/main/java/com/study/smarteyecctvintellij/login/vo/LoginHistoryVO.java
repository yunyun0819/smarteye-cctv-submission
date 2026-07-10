package com.study.smarteyecctvintellij.login.vo;

import lombok.Builder;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@Builder
public class LoginHistoryVO {
    private Long lhId;
    private Long uId;
    private String lhAttemptEmail;
    private String lhLoginType;
    private String lhStatus;
    private String lhIpAddress;
    private LocalDateTime lhCreatedAt;
}
