package com.study.smarteyecctvintellij.camera.mapper;

import com.study.smarteyecctvintellij.camera.vo.CameraAiVO;
import com.study.smarteyecctvintellij.camera.vo.CameraConfigVO;
import com.study.smarteyecctvintellij.camera.vo.CameraVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface CameraMapper {
    int insertCamera(CameraVO vo);
    int insertCameraAi(CameraAiVO vo);
    int insertCameraConfig(CameraConfigVO vo);

    List<CameraVO> selectCamerasByUserId(String userId);
    List<CameraVO> selectAllOnlineCameras();
    CameraVO selectCameraById(Long cId);
    List<CameraAiVO> selectCameraAiByCameraId(Long cameraId);
    Integer selectStorageTimeByCameraId(Long cameraId);
    int countCamerasByUserId(String userId);

    int updateCamera(CameraVO vo);
    int updateCameraStatus(@Param("cId") Long cId, @Param("status") String status);
    int softDeleteCamera(Long cId);
    int deleteCameraAiByCameraId(Long cId);
    int updateCameraConfig(@Param("cId") Long cId, @Param("storageTime") Integer storageTime);
    int updateCameraAiConfig(@Param("cId") Long cId, @Param("caType") Integer caType,
                              @Param("caNumber") Integer caNumber, @Param("caConfig") String caConfig);
}
