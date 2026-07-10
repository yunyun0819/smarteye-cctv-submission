package com.study.smarteyecctvintellij.camera.vehicle.service;

import com.study.smarteyecctvintellij.camera.vehicle.mapper.VehicleMapper;
import com.study.smarteyecctvintellij.camera.vehicle.vo.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class VehicleService {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss");

    private final VehicleMapper vehicleMapper;

    public List<VehicleEntryLogResponse> getEntryLogs(String userId, String plate) {
        return vehicleMapper.selectEntryLogsByUserId(userId, plate).stream()
                .map(this::toEntryLogResponse)
                .collect(Collectors.toList());
    }

    public List<VehicleBlacklistResponse> getBlacklist(String userId) {
        return vehicleMapper.selectBlacklistByUserId(userId).stream()
                .map(this::toBlacklistResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public VehicleBlacklistResponse addBlacklist(String userId, VehicleBlacklistRequest req) {
        if (vehicleMapper.selectBlacklistByUserIdAndPlate(userId, req.getPlate()) != null) {
            throw new RuntimeException("이미 등록된 블랙리스트 번호판입니다: " + req.getPlate());
        }
        VehicleBlacklistVO vo = new VehicleBlacklistVO();
        vo.setUId(userId);
        vo.setPlateText(req.getPlate());
        vo.setReason(req.getReason());
        vo.setAddedBy(req.getAddedBy());
        vo.setAddedAt(LocalDate.now());
        vo.setHitCount(0);
        vehicleMapper.insertBlacklist(vo);
        return toBlacklistResponse(vo);
    }

    @Transactional
    public void removeBlacklist(String userId, Long id) {
        vehicleMapper.deleteBlacklistByIdAndUserId(id, userId);
    }

    public List<RegularVehicleResponse> getRegular(String userId) {
        return vehicleMapper.selectRegularByUserId(userId).stream()
                .map(this::toRegularResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public RegularVehicleResponse addRegular(String userId, RegularVehicleRequest req) {
        if (vehicleMapper.selectRegularByUserIdAndPlate(userId, req.getPlate()) != null) {
            throw new RuntimeException("이미 등록된 정기차량 번호판입니다: " + req.getPlate());
        }
        RegularVehicleVO vo = new RegularVehicleVO();
        vo.setUId(userId);
        vo.setPlateText(req.getPlate());
        vo.setOwnerName(req.getOwnerName());
        vo.setMemo(req.getMemo());
        vo.setAddedBy(req.getAddedBy());
        vo.setAddedAt(LocalDate.now());
        vehicleMapper.insertRegular(vo);
        return toRegularResponse(vo);
    }

    @Transactional
    public void removeRegular(String userId, Long id) {
        vehicleMapper.deleteRegularByIdAndUserId(id, userId);
    }

    private RegularVehicleResponse toRegularResponse(RegularVehicleVO vo) {
        RegularVehicleResponse res = new RegularVehicleResponse();
        res.setId(vo.getCrvId());
        res.setPlate(vo.getPlateText());
        res.setOwnerName(vo.getOwnerName());
        res.setMemo(vo.getMemo());
        res.setAddedDate(vo.getAddedAt() != null ? vo.getAddedAt().format(DATE_FMT) : null);
        res.setAddedBy(vo.getAddedBy());
        return res;
    }

    private VehicleEntryLogResponse toEntryLogResponse(VehicleEntryLogVO vo) {
        VehicleEntryLogResponse res = new VehicleEntryLogResponse();
        res.setId(vo.getEventId());
        res.setTime(vo.getDetectedAt() != null ? vo.getDetectedAt().format(TIME_FMT) : null);
        res.setDate(vo.getDetectedAt() != null ? vo.getDetectedAt().format(DATE_FMT) : null);
        res.setCamera(vo.getCameraName());
        res.setCameraId(vo.getCameraId());
        res.setPlate(vo.getPlateText());
        res.setStatus(vo.getStatus());
        res.setIsBlacklist(vo.getIsBlacklist());
        res.setIsRegular(vo.getIsRegular());
        return res;
    }

    private VehicleBlacklistResponse toBlacklistResponse(VehicleBlacklistVO vo) {
        VehicleBlacklistResponse res = new VehicleBlacklistResponse();
        res.setId(vo.getCvbId());
        res.setPlate(vo.getPlateText());
        res.setReason(vo.getReason());
        res.setAddedDate(vo.getAddedAt() != null ? vo.getAddedAt().format(DATE_FMT) : null);
        res.setAddedBy(vo.getAddedBy());
        res.setHits(vo.getHitCount());
        return res;
    }
}
