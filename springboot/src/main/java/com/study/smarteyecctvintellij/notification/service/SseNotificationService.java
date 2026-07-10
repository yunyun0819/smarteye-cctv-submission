package com.study.smarteyecctvintellij.notification.service;

import com.study.smarteyecctvintellij.notification.vo.NotificationDto;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Slf4j
@Service
public class SseNotificationService {

    // userId → 해당 사용자의 활성 SseEmitter 목록 (같은 계정으로 여러 탭/기기에서 접속해도 모두 알림을 받도록 리스트로 관리)
    private final Map<Long, List<SseEmitter>> emitters = new ConcurrentHashMap<>();

    /**
     * SSE 구독 - 클라이언트가 /api/notifications/stream 에 접속할 때 호출
     */
    public SseEmitter subscribe(Long userId) {
        SseEmitter emitter = new SseEmitter(Long.MAX_VALUE);
        List<SseEmitter> userEmitters = emitters.computeIfAbsent(userId, k -> new CopyOnWriteArrayList<>());

        emitter.onCompletion(() -> {
            userEmitters.remove(emitter);
            log.info("SSE 연결 종료 - userId: {}", userId);
        });
        emitter.onTimeout(() -> {
            userEmitters.remove(emitter);
            log.info("SSE 타임아웃 - userId: {}", userId);
        });
        emitter.onError(e -> {
            userEmitters.remove(emitter);
            log.warn("SSE 오류 - userId: {}, error: {}", userId, e.getMessage());
        });

        userEmitters.add(emitter);

        // 연결 직후 connect 이벤트 전송 (브라우저 연결 확인용)
        try {
            emitter.send(SseEmitter.event().name("connect").data("connected"));
            log.info("SSE 구독 시작 - userId: {}", userId);
        } catch (IOException e) {
            userEmitters.remove(emitter);
        }

        return emitter;
    }

    /**
     * 특정 유저에게 실시간 알림 전송 - 해당 유저의 모든 활성 탭/기기로 전송
     */
    public void sendToUser(Long userId, NotificationDto notif) {
        List<SseEmitter> userEmitters = emitters.get(userId);
        if (userEmitters == null || userEmitters.isEmpty()) {
            log.debug("SSE 에미터 없음 - userId: {} (미접속 상태)", userId);
            return;
        }
        for (SseEmitter emitter : userEmitters) {
            try {
                emitter.send(SseEmitter.event()
                        .name("notification")
                        .data(notif, MediaType.APPLICATION_JSON));
            } catch (IOException e) {
                userEmitters.remove(emitter);
                log.warn("SSE 전송 실패, 에미터 제거 - userId: {}", userId);
            }
        }
        log.info("SSE 알림 전송 - userId: {}, type: {}, 대상 탭 {}개", userId, notif.getType(), userEmitters.size());
    }

    /**
     * SSE 유휴 연결 유지용 하트비트 - 배포 환경의 리버스 프록시/로드밸런서가
     * 일정 시간 데이터가 없는 연결을 강제로 끊는 것을 방지한다.
     * EventSource는 named 이벤트에 리스너가 없으면 조용히 무시하므로 프론트 변경은 불필요.
     */
    @Scheduled(fixedDelayString = "${notification.sse.heartbeat-interval-ms:30000}")
    public void sendHeartbeat() {
        if (!emitters.isEmpty()) {
            log.debug("SSE 하트비트 전송 - 대상 사용자 {}명", emitters.size());
        }
        for (Map.Entry<Long, List<SseEmitter>> entry : emitters.entrySet()) {
            List<SseEmitter> userEmitters = entry.getValue();
            for (SseEmitter emitter : userEmitters) {
                try {
                    emitter.send(SseEmitter.event().name("heartbeat").data("ping"));
                } catch (IOException e) {
                    userEmitters.remove(emitter);
                    log.debug("SSE 하트비트 전송 실패, 에미터 제거 - userId: {}", entry.getKey());
                }
            }
        }
    }
}
