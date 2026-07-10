package com.study.smarteyecctvintellij.camera.face.mapper;

import com.study.smarteyecctvintellij.camera.face.vo.RegisteredFaceVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface FaceMapper {
    List<RegisteredFaceVO> selectFacesByUserId(@Param("userId") String userId);
    RegisteredFaceVO selectFaceByUserIdAndName(@Param("userId") String userId, @Param("personName") String personName);
    void insertFace(RegisteredFaceVO vo);
    void deleteFaceByIdAndUserId(@Param("id") Long id, @Param("userId") String userId);
}
