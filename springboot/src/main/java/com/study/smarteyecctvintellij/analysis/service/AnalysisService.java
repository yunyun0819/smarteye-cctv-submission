package com.study.smarteyecctvintellij.analysis.service;

import com.study.smarteyecctvintellij.analysis.mapper.AnalysisMapper;
import com.study.smarteyecctvintellij.analysis.vo.CameraUtilizationResponse;
import com.study.smarteyecctvintellij.analysis.vo.DetectionResponse;
import com.study.smarteyecctvintellij.analysis.vo.PersonHourlyResponse;
import com.study.smarteyecctvintellij.analysis.vo.VehicleHourlyResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class AnalysisService {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss");
    private static final int RECENT_DETECTIONS_LIMIT = 200;
    private static final Map<String, String> TYPE_CODE_TO_FRONT = Map.of(
            "person", "person",
            "vehicle", "vehicle",
            "shield", "anomaly",
            "alert", "anomaly"
    );

    private final AnalysisMapper analysisMapper;

    /** 기간(day/week/month) → [시작, 끝) 날짜 범위. day=오늘, week=최근 7일, month=최근 30일(전부 오늘 포함). */
    private LocalDateTime[] resolveDateRange(String period) {
        LocalDate today = LocalDate.now();
        LocalDate start = switch (period == null ? "day" : period) {
            case "week" -> today.minusDays(6);
            case "month" -> today.minusDays(29);
            default -> today;
        };
        return new LocalDateTime[]{start.atStartOfDay(), today.plusDays(1).atStartOfDay()};
    }

    public List<PersonHourlyResponse> getHourlyPersons(String userId, String period) {
        LocalDateTime[] range = resolveDateRange(period);
        Map<Integer, Long> byHour = analysisMapper.selectHourlyPersonCounts(userId, range[0], range[1]).stream()
                .collect(Collectors.toMap(
                        row -> ((Number) row.get("hourVal")).intValue(),
                        row -> ((Number) row.get("cnt")).longValue()));

        List<PersonHourlyResponse> result = new ArrayList<>();
        for (int hour = 0; hour < 24; hour++) {
            PersonHourlyResponse res = new PersonHourlyResponse();
            res.setTime(String.format("%02d시", hour));
            res.setValue(byHour.getOrDefault(hour, 0L).intValue());
            result.add(res);
        }
        return result;
    }

    public List<VehicleHourlyResponse> getHourlyVehicles(String userId, String period) {
        LocalDateTime[] range = resolveDateRange(period);
        Map<Integer, int[]> byHour = new HashMap<>();
        for (Map<String, Object> row : analysisMapper.selectHourlyVehicleCounts(userId, range[0], range[1])) {
            int hour = ((Number) row.get("hourVal")).intValue();
            String status = (String) row.get("status");
            int cnt = ((Number) row.get("cnt")).intValue();
            int[] pair = byHour.computeIfAbsent(hour, k -> new int[2]);
            if ("entrance".equals(status)) {
                pair[0] += cnt;
            } else if ("exit".equals(status)) {
                pair[1] += cnt;
            }
        }

        List<VehicleHourlyResponse> result = new ArrayList<>();
        for (int hour = 0; hour < 24; hour++) {
            int[] pair = byHour.getOrDefault(hour, new int[2]);
            VehicleHourlyResponse res = new VehicleHourlyResponse();
            res.setTime(String.format("%02d시", hour));
            res.setEntrance(pair[0]);
            res.setExit(pair[1]);
            result.add(res);
        }
        return result;
    }

    public List<CameraUtilizationResponse> getUtilization(String userId, String period) {
        LocalDateTime[] range = resolveDateRange(period);
        return analysisMapper.selectCameraUtilization(userId, range[0], range[1]).stream()
                .map(row -> {
                    CameraUtilizationResponse res = new CameraUtilizationResponse();
                    res.setName((String) row.get("name"));
                    res.setDetections(((Number) row.get("detections")).intValue());
                    res.setAlerts(((Number) row.get("alerts")).intValue());
                    res.setUptime(estimateUptime((String) row.get("status")));
                    return res;
                })
                .collect(Collectors.toList());
    }

    /** 카메라 상태 변화 이력을 저장하는 테이블이 없어 현재 c_status만으로 근사 산출한다. */
    private double estimateUptime(String status) {
        if ("ONLINE".equalsIgnoreCase(status)) {
            return 99.9;
        }
        if ("ERROR".equalsIgnoreCase(status)) {
            return 85.0;
        }
        return 0.0;
    }

    public List<DetectionResponse> getRecentDetections(String userId) {
        return analysisMapper.selectRecentDetections(userId, RECENT_DETECTIONS_LIMIT).stream()
                .map(this::toDetectionResponse)
                .collect(Collectors.toList());
    }

    private DetectionResponse toDetectionResponse(Map<String, Object> row) {
        DetectionResponse res = new DetectionResponse();
        res.setId(((Number) row.get("id")).longValue());
        res.setType(TYPE_CODE_TO_FRONT.getOrDefault((String) row.get("typeCode"), "anomaly"));
        res.setCamera((String) row.get("camera"));
        res.setCameraId(((Number) row.get("cameraId")).longValue());

        Number confidence = (Number) row.get("confidence");
        res.setConfidence(confidence != null ? Math.round(confidence.doubleValue() * 1000) / 10.0 : 0.0);

        String plateNumber = (String) row.get("plateNumber");
        res.setDetail(plateNumber != null && !plateNumber.isBlank()
                ? "번호판: " + plateNumber
                : (String) row.get("detail"));

        Object detectedAt = row.get("detectedAt");
        res.setTime(detectedAt instanceof LocalDateTime dt ? dt.format(TIME_FMT) : null);
        return res;
    }

    /** GET /api/analysis/export — 리포트 페이지(요약 KPI/시간별 인원·차량/카메라별 활용) CSV */
    public byte[] exportReportCsv(String userId, String period) {
        String periodLabel = switch (period == null ? "day" : period) {
            case "week" -> "주간(최근 7일)";
            case "month" -> "월간(최근 30일)";
            default -> "일간(오늘)";
        };

        List<PersonHourlyResponse> persons = getHourlyPersons(userId, period);
        List<VehicleHourlyResponse> vehicles = getHourlyVehicles(userId, period);
        List<CameraUtilizationResponse> utilization = getUtilization(userId, period);

        StringBuilder csv = new StringBuilder();
        csv.append("통계 리포트,").append(periodLabel)
                .append(",생성시각,").append(LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")))
                .append('\n').append('\n');

        csv.append("시간별 인원/차량 현황\n");
        csv.append("시간,인원,입차,출차\n");
        for (int hour = 0; hour < 24; hour++) {
            csv.append(persons.get(hour).getTime()).append(',')
                    .append(persons.get(hour).getValue()).append(',')
                    .append(vehicles.get(hour).getEntrance()).append(',')
                    .append(vehicles.get(hour).getExit()).append('\n');
        }

        csv.append('\n').append("카메라별 활용 현황\n");
        csv.append("카메라명,감지 건수,가동률(%),알림 발생\n");
        for (CameraUtilizationResponse u : utilization) {
            csv.append(escapeCsv(u.getName())).append(',')
                    .append(u.getDetections()).append(',')
                    .append(u.getUptime()).append(',')
                    .append(u.getAlerts()).append('\n');
        }

        byte[] bom = new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};
        byte[] body = csv.toString().getBytes(StandardCharsets.UTF_8);
        byte[] result = new byte[bom.length + body.length];
        System.arraycopy(bom, 0, result, 0, bom.length);
        System.arraycopy(body, 0, result, bom.length, body.length);
        return result;
    }

    private String escapeCsv(String value) {
        if (value == null) return "";
        if (value.contains(",") || value.contains("\"") || value.contains("\n")) {
            return "\"" + value.replace("\"", "\"\"") + "\"";
        }
        return value;
    }
}
