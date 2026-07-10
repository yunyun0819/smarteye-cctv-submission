/**
 * 등록 인물(안면 인식) CRUD.
 * 사진은 base64로 camera_registered_face에 저장하고 상태를 PENDING으로 둔다 —
 * 임베딩 계산은 FastAPI(face_enrollment 워커)가 폴링으로 처리해 READY/FAILED로 전환한다.
 */
package com.study.smarteyecctvintellij.camera.face.service;

import com.study.smarteyecctvintellij.camera.face.mapper.FaceMapper;
import com.study.smarteyecctvintellij.camera.face.vo.RegisteredFaceRequest;
import com.study.smarteyecctvintellij.camera.face.vo.RegisteredFaceResponse;
import com.study.smarteyecctvintellij.camera.face.vo.RegisteredFaceVO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FaceService {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd");

    private final FaceMapper faceMapper;

    public List<RegisteredFaceResponse> getFaces(String userId) {
        return faceMapper.selectFacesByUserId(userId).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public RegisteredFaceResponse addFace(String userId, RegisteredFaceRequest req) {
        if (req.getPersonName() == null || req.getPersonName().isBlank()) {
            throw new IllegalArgumentException("인물 이름은 필수입니다.");
        }
        if (req.getImageBase64() == null || req.getImageBase64().isBlank()) {
            throw new IllegalArgumentException("얼굴 사진은 필수입니다.");
        }
        if (faceMapper.selectFaceByUserIdAndName(userId, req.getPersonName()) != null) {
            throw new RuntimeException("이미 등록된 인물 이름입니다: " + req.getPersonName());
        }
        RegisteredFaceVO vo = new RegisteredFaceVO();
        vo.setUId(userId);
        vo.setPersonName(req.getPersonName());
        vo.setImage(req.getImageBase64());
        vo.setStatus("PENDING");
        vo.setAddedAt(LocalDateTime.now());
        faceMapper.insertFace(vo);
        return toResponse(vo);
    }

    @Transactional
    public void removeFace(String userId, Long id) {
        faceMapper.deleteFaceByIdAndUserId(id, userId);
    }

    private RegisteredFaceResponse toResponse(RegisteredFaceVO vo) {
        RegisteredFaceResponse res = new RegisteredFaceResponse();
        res.setId(vo.getCrfId());
        res.setPersonName(vo.getPersonName());
        res.setImage(vo.getImage());
        res.setStatus(vo.getStatus());
        res.setError(vo.getError());
        res.setAddedDate(vo.getAddedAt() != null ? vo.getAddedAt().format(DATE_FMT) : null);
        return res;
    }
}
