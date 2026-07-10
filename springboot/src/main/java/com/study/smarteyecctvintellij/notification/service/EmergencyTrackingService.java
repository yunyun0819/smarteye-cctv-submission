package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.notification.mapper.EmergencyCaseMapper;
import com.study.smarteyecctvintellij.notification.mapper.EmergencyLocationHistoryMapper;
import com.study.smarteyecctvintellij.notification.vo.EmergencyCaseVO;
import com.study.smarteyecctvintellij.notification.vo.EmergencyLocationHistoryVO;
import com.study.smarteyecctvintellij.notification.vo.FallEventCallbackVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class EmergencyTrackingService {

    // 이 시간 안에 같은 사용자의 진행 중(ACTIVE) 사건이 있으면 새 사건을 만들지 않고
    // 위치 이력만 이어붙인다 (카메라를 옮겨가며 감지돼도 하나의 사건으로 동선 추적)
    private static final int CASE_REUSE_WINDOW_MINUTES = 30;

    private final EmergencyCaseMapper emergencyCaseMapper;
    private final EmergencyLocationHistoryMapper emergencyLocationHistoryMapper;

    /**
     * 감지 이벤트를 응급 사건에 기록 - 알림 저장 직후와 중복(dedup) 재감지 양쪽에서 호출된다.
     * 최근 CASE_REUSE_WINDOW_MINUTES 내 진행 중 사건이 있으면 위치 이력만 추가(동선 누적),
     * 없으면 새 사건을 생성한다.
     *
     * @param userId         알림 수신 사용자 ID
     * @param notificationId 연결할 알림 ID (사건 신규 생성 시에만 사용)
     * @param event          Python AI 서버로부터 전달된 감지 이벤트
     */
    public void recordEvent(Long userId, Long notificationId, FallEventCallbackVO event) {
        EmergencyCaseVO active = emergencyCaseMapper.selectLatestActiveByUserWithin(userId, CASE_REUSE_WINDOW_MINUTES);
        if (active != null) {
            addHistory(active.getCaseId(), event);
            return;
        }
        createCaseWithHistory(userId, notificationId, event);
    }

    /**
     * 응급 사건 생성 + 첫 번째 위치 이력 저장
     *
     * @param userId         알림 수신 사용자 ID
     * @param notificationId 저장된 알림 ID
     * @param event          Python AI 서버로부터 전달된 감지 이벤트
     */
    public void createCaseWithHistory(Long userId, Long notificationId, FallEventCallbackVO event) {
        // 1) 응급 사건 생성
        EmergencyCaseVO caseVO = new EmergencyCaseVO();
        caseVO.setUserId(userId);
        caseVO.setNotificationId(notificationId);
        caseVO.setEventType(event.getEventType());
        caseVO.setCameraId(event.getCameraId());

        int inserted = emergencyCaseMapper.insertEmergencyCase(caseVO);
        if (inserted == 0) {
            log.warn("응급 사건 저장 실패 - userId: {}, eventType: {}", userId, event.getEventType());
            return;
        }

        // 2) 첫 번째 위치 이력 저장 (insert 후 caseVO.caseId에 생성된 PK 세팅됨)
        insertHistory(caseVO.getCaseId(), event);

        log.info("응급 사건 생성 완료 - caseId: {}, userId: {}, eventType: {}, cameraId: {}",
                caseVO.getCaseId(), userId, event.getEventType(), event.getCameraId());
    }

    /**
     * 위치 이력 추가
     * - 동일 사건에서 추가 감지가 발생할 때 호출
     *
     * @param caseId 응급 사건 ID
     * @param event  추가 감지 이벤트
     */
    public void addHistory(Long caseId, FallEventCallbackVO event) {
        insertHistory(caseId, event);
        log.info("위치 이력 추가 - caseId: {}, cameraId: {}", caseId, event.getCameraId());
    }

    /**
     * 사건 종료 처리 (ACTIVE → RESOLVED) - 본인 소유 사건만
     *
     * @param userId 요청 사용자 ID
     * @param caseId 응급 사건 ID
     */
    public boolean resolveCase(Long userId, Long caseId) {
        boolean resolved = emergencyCaseMapper.updateStatusResolved(caseId, userId) > 0;
        if (resolved) {
            log.info("응급 사건 종료 처리 - caseId: {}, userId: {}", caseId, userId);
        }
        return resolved;
    }

    /**
     * 사용자의 전체 응급 사건 목록 조회
     *
     * @param userId 사용자 ID
     */
    public List<EmergencyCaseVO> getCasesByUserId(Long userId) {
        return emergencyCaseMapper.selectByUserId(userId);
    }

    /**
     * 사건별 위치 이력 전체 조회 (감지 시각 오름차순) - 본인 소유 사건만
     *
     * @param userId 요청 사용자 ID
     * @param caseId 응급 사건 ID
     */
    public List<EmergencyLocationHistoryVO> getHistoryByCaseId(Long userId, Long caseId) {
        EmergencyCaseVO caseVO = emergencyCaseMapper.selectByCaseId(caseId);
        if (caseVO == null || !userId.equals(caseVO.getUserId())) {
            return List.of();
        }
        return emergencyLocationHistoryMapper.selectByCaseId(caseId);
    }

    /**
     * 알림 상세 모달용 사건 조회 - 알림에 직접 연결된 사건을 먼저 찾고,
     * 없으면(사건에 이어붙여진 후속 알림 등) 사용자의 가장 최근 진행 중 사건으로 fallback.
     * 본인 알림/사건이 아니면 null.
     */
    public EmergencyCaseVO getCaseForNotification(Long userId, Long notificationId) {
        EmergencyCaseVO byNotification = emergencyCaseMapper.selectByNotificationId(notificationId);
        if (byNotification != null) {
            return userId.equals(byNotification.getUserId()) ? byNotification : null;
        }
        return emergencyCaseMapper.selectLatestActiveByUserId(userId);
    }

    // ── private ──────────────────────────────────────────────────────────────

    private void insertHistory(Long caseId, FallEventCallbackVO event) {
        EmergencyLocationHistoryVO history = new EmergencyLocationHistoryVO();
        history.setCaseId(caseId);
        history.setCameraId(event.getCameraId());
        history.setTrackId(event.getTrackId());
        history.setEventType(event.getEventType());
        history.setConfidence(event.getConfidence());

        emergencyLocationHistoryMapper.insertHistory(history);
    }
}
