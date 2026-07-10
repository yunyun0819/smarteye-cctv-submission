package com.study.smarteyecctvintellij.camera;

import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

@Slf4j
@RestController
@RequestMapping("/api/camera/preview")
public class CameraPreviewController {

    /**
     * RTSP 연결 확인 — FFmpeg으로 1프레임 추출 시도 (최대 5초 타임아웃)
     * POST /api/camera/preview/check
     * Body: { "rtspUrl": "rtsp://admin:1234@192.168.1.101:554/stream" }
     */
    @PostMapping("/check")
    public ResponseEntity<?> check(@RequestBody Map<String, String> body) {
        String rtspUrl = body.get("rtspUrl");

        if (rtspUrl == null || rtspUrl.isBlank()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("connected", false, "reason", "RTSP URL이 필요합니다"));
        }
        if (!rtspUrl.startsWith("rtsp://") && !rtspUrl.startsWith("rtsps://")
                && !rtspUrl.startsWith("http://") && !rtspUrl.startsWith("https://")) {
            return ResponseEntity.badRequest()
                    .body(Map.of("connected", false, "reason", "URL 형식이 올바르지 않습니다 (rtsp:// 또는 http:// 로 시작해야 합니다)"));
        }

        long start = System.currentTimeMillis();
        Process process = null;
        try {
            boolean isRtsp = rtspUrl.startsWith("rtsp");
            ProcessBuilder pb = isRtsp
                    ? new ProcessBuilder("ffmpeg",
                            "-rtsp_transport", "tcp",
                            "-stimeout", "4000000",
                            "-i", rtspUrl,
                            "-vframes", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1")
                    : new ProcessBuilder("ffmpeg",
                            "-i", rtspUrl,
                            "-vframes", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1");
            process = pb.start();

            final Process p = process;
            Thread.ofVirtual().start(() -> {
                try { p.getInputStream().transferTo(OutputStream.nullOutputStream()); }
                catch (IOException ignored) {}
            });

            // stderr를 문자열로 읽어 로그 및 응답에 활용
            String ffmpegErr;
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(process.getErrorStream()))) {
                ffmpegErr = reader.lines()
                        .filter(l -> l.contains("Error") || l.contains("error") || l.contains("Invalid") || l.contains("Connection") || l.contains("refused") || l.contains("No route"))
                        .collect(Collectors.joining(" | "));
            }

            boolean done = process.waitFor(6, TimeUnit.SECONDS);
            long latencyMs = System.currentTimeMillis() - start;

            if (!done) {
                process.destroyForcibly();
                return ResponseEntity.badRequest()
                        .body(Map.of("connected", false, "reason", "연결 시간 초과 (6초) — IP 주소와 포트를 확인하세요"));
            }
            if (process.exitValue() == 0) {
                log.info("RTSP 연결 성공: {} ({}ms)", rtspUrl, latencyMs);
                return ResponseEntity.ok(Map.of("connected", true, "latencyMs", latencyMs));
            }

            log.warn("RTSP 연결 실패: {} | FFmpeg: {}", rtspUrl, ffmpegErr);
            String reason = ffmpegErr.isBlank()
                    ? "RTSP 연결 실패 — URL 또는 인증 정보를 확인하세요"
                    : "FFmpeg 오류: " + ffmpegErr;
            return ResponseEntity.badRequest()
                    .body(Map.of("connected", false, "reason", reason));

        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            if (process != null) process.destroyForcibly();
            return ResponseEntity.internalServerError()
                    .body(Map.of("connected", false, "reason", "요청이 중단되었습니다"));
        } catch (IOException e) {
            log.error("FFmpeg 실행 오류: {}", e.getMessage());
            return ResponseEntity.internalServerError()
                    .body(Map.of("connected", false, "reason", "FFmpeg를 찾을 수 없습니다. 서버에 FFmpeg가 설치되어 있는지 확인하세요"));
        }
    }

    /**
     * RTSP → MJPEG HTTP 스트리밍
     * GET /api/camera/preview/stream?rtsp={인코딩된 RTSP URL}
     * <img> 태그 src로 직접 사용 가능
     */
    @GetMapping("/stream")
    public void stream(@RequestParam String rtsp, HttpServletResponse response) throws IOException {
        response.setContentType("multipart/x-mixed-replace; boundary=ffmpeg");
        response.setHeader("Cache-Control", "no-cache, no-store");
        response.setHeader("Pragma", "no-cache");
        response.setHeader("Connection", "keep-alive");

        Process process = null;
        try {
            process = new ProcessBuilder(
                    "ffmpeg",
                    "-i", rtsp,
                    "-f", "mpjpeg",       // multipart JPEG 출력 포맷
                    "-q:v", "5",          // JPEG 품질 (1=최고, 31=최저)
                    "-vf", "fps=10,scale=640:360",  // 10fps, 640x360으로 다운스케일
                    "pipe:1"
            )
            .redirectErrorStream(false)
            .start();

            // stderr 소비 (백그라운드) — 블로킹 방지
            final Process p = process;
            Thread.ofVirtual().start(() -> {
                try { p.getErrorStream().transferTo(OutputStream.nullOutputStream()); }
                catch (IOException ignored) {}
            });

            try (InputStream in = process.getInputStream();
                 OutputStream out = response.getOutputStream()) {
                byte[] buf = new byte[8192];
                int len;
                while ((len = in.read(buf)) != -1) {
                    out.write(buf, 0, len);
                    out.flush();
                }
            }

        } catch (IOException e) {
            // 클라이언트가 모달을 닫으면 연결이 끊겨 IOException 발생 — 정상 종료
            log.debug("스트림 연결 종료 (클라이언트 disconnect): {}", e.getMessage());
        } finally {
            if (process != null) {
                process.destroyForcibly();
                log.info("FFmpeg 프로세스 종료 (rtsp={})", rtsp);
            }
        }
    }
}
