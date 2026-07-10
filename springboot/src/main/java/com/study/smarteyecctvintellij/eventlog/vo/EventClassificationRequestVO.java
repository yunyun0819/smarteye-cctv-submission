/** [김도희] Python AI 서버 /event/classify 요청 VO (Spring → AI 서버) */
package com.study.smarteyecctvintellij.eventlog.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class EventClassificationRequestVO {
    private String eventType;
    private int hour;
    private int frequency1h;
    private String location;
    private String model;
    private String isBlacklist;
}
