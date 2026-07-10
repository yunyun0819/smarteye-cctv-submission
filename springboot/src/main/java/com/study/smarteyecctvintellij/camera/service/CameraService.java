package com.study.smarteyecctvintellij.camera.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.study.smarteyecctvintellij.camera.mapper.CameraMapper;
import com.study.smarteyecctvintellij.camera.vo.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class CameraService {

    private final CameraMapper cameraMapper;
    // 이 프로젝트엔 Spring이 자동 등록하는 ObjectMapper 빈이 없어 직접 생성해 사용
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Transactional
    public CameraResponse registerCamera(String userId, CameraRegisterRequest req) {
        // 1. camera INSERT
        CameraVO camera = new CameraVO();
        camera.setUId(userId);
        camera.setUAccountType(req.getUAccountType() != null ? req.getUAccountType() : "PERSONAL");
        camera.setRtsp(req.getRtsp());
        camera.setCName(req.getName());
        camera.setCLocation(req.getLocation());
        camera.setCSecurityLevel(req.getSecurityLevel() != null ? req.getSecurityLevel() : 1);
        camera.setCStatus(req.getStatus() != null ? req.getStatus() : "OFFLINE");
        cameraMapper.insertCamera(camera);

        Long cId = camera.getCId();

        // 2. camera_ai INSERT
        List<CameraAiVO> aiList = req.getCameraAi();
        if (aiList != null) {
            for (CameraAiVO ai : aiList) {
                ai.setCId(cId);
                cameraMapper.insertCameraAi(ai);
            }
        }

        // 3. camera_configs INSERT (cc_order = 이 사용자의 현재 카메라 수)
        int order = cameraMapper.countCamerasByUserId(userId);
        CameraConfigVO config = new CameraConfigVO();
        config.setCId(cId);
        config.setCcOrder(order);
        config.setCcSize("1");
        config.setCcStorageTime(req.getStorageTime() != null ? req.getStorageTime() : 30);
        cameraMapper.insertCameraConfig(config);

        return toResponse(camera, aiList, config.getCcStorageTime());
    }

    public List<CameraResponse> getCamerasByUser(String userId) {
        return cameraMapper.selectCamerasByUserId(userId).stream()
                .map(cam -> {
                    List<CameraAiVO> aiList = cameraMapper.selectCameraAiByCameraId(cam.getCId());
                    Integer storageTime = cameraMapper.selectStorageTimeByCameraId(cam.getCId());
                    return toResponse(cam, aiList, storageTime);
                })
                .collect(Collectors.toList());
    }

    private CameraResponse toResponse(CameraVO cam, List<CameraAiVO> aiList, Integer storageTime) {
        CameraResponse res = new CameraResponse();
        res.setId(cam.getCId());
        res.setName(cam.getCName());
        res.setLocation(cam.getCLocation());
        res.setRtsp(cam.getRtsp());
        res.setStatus(cam.getCStatus());
        res.setSecurityLevel(cam.getCSecurityLevel());
        res.setCameraType(resolveCameraType(aiList));
        res.setCameraAi(aiList);
        res.setStorageTime(storageTime != null ? storageTime : 30);
        res.setRegisteredAt(cam.getCRegisteredAt() != null ? cam.getCRegisteredAt().toString() : null);
        return res;
    }

    /** 소유권 검증 — 다른 사용자의 카메라를 id만으로 수정/삭제하지 못하도록 모든 변경 계열에서 사용 */
    private CameraVO getOwnedCamera(Long cId, String userId) {
        CameraVO camera = cameraMapper.selectCameraById(cId);
        if (camera == null || camera.getCDeletedAt() != null || !camera.getUId().equals(userId)) {
            throw new RuntimeException("Camera not found: " + cId);
        }
        return camera;
    }

    @Transactional
    public void updateCameraStatus(String userId, Long cId, String status) {
        getOwnedCamera(cId, userId);
        cameraMapper.updateCameraStatus(cId, status);
    }

    @Transactional
    public CameraResponse updateCamera(String userId, Long cId, CameraRegisterRequest req) {
        CameraVO camera = getOwnedCamera(cId, userId);

        camera.setRtsp(req.getRtsp());
        camera.setCName(req.getName());
        camera.setCLocation(req.getLocation());
        if (req.getSecurityLevel() != null) camera.setCSecurityLevel(req.getSecurityLevel());
        cameraMapper.updateCamera(camera);

        List<CameraAiVO> aiList = req.getCameraAi();
        if (aiList != null) {
            cameraMapper.deleteCameraAiByCameraId(cId);
            for (CameraAiVO ai : aiList) {
                ai.setCId(cId);
                cameraMapper.insertCameraAi(ai);
            }
        } else {
            aiList = cameraMapper.selectCameraAiByCameraId(cId);
        }

        if (req.getStorageTime() != null) {
            cameraMapper.updateCameraConfig(cId, req.getStorageTime());
        }
        Integer storageTime = cameraMapper.selectStorageTimeByCameraId(cId);
        List<CameraAiVO> finalAiList = aiList != null ? aiList : cameraMapper.selectCameraAiByCameraId(cId);
        return toResponse(camera, finalAiList, storageTime);
    }

    /** 소프트 삭제 — 실제 row는 남기고 c_deleted_at만 채워 목록 조회에서 제외한다. */
    @Transactional
    public void deleteCamera(String userId, Long cId) {
        getOwnedCamera(cId, userId);
        cameraMapper.softDeleteCamera(cId);
    }

    /**
     * entry_log(가상선/페어링)·illegal_parking(폴리곤/임계시간) 등 옵션별 부가 설정 저장.
     * 실제 AI 러너 기동/재기동은 FastAPI(fastapi/) 쪽 reconciliation loop가 camera_ai를
     * 주기적으로 폴링해 알아서 반영하므로 여기서는 설정 저장만 담당한다.
     */
    public void updateAiConfig(String userId, Long cId, CameraAiConfigRequest req) {
        getOwnedCamera(cId, userId);
        try {
            String json = objectMapper.writeValueAsString(req.getConfig());
            cameraMapper.updateCameraAiConfig(cId, req.getCaType(), req.getCaNumber(), json);
        } catch (Exception e) {
            throw new RuntimeException("ca_config 저장 실패: " + e.getMessage(), e);
        }
    }

    private String resolveCameraType(List<CameraAiVO> aiList) {
        if (aiList == null || aiList.isEmpty()) return null;
        return switch (aiList.get(0).getCaType()) {
            case 0 -> "parking";
            case 1 -> "entrance";
            case 2 -> "indoor";
            case 3 -> "outdoor";
            default -> null;
        };
    }
}
