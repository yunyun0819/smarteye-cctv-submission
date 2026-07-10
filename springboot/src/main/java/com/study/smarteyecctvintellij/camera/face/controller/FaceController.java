package com.study.smarteyecctvintellij.camera.face.controller;

import com.study.smarteyecctvintellij.camera.face.service.FaceService;
import com.study.smarteyecctvintellij.camera.face.vo.RegisteredFaceRequest;
import com.study.smarteyecctvintellij.camera.face.vo.RegisteredFaceResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/faces")
@RequiredArgsConstructor
public class FaceController {

    private final FaceService faceService;

    @GetMapping
    public ResponseEntity<List<RegisteredFaceResponse>> getFaces(Authentication authentication) {
        String userId = authentication.getName();
        return ResponseEntity.ok(faceService.getFaces(userId));
    }

    @PostMapping
    public ResponseEntity<RegisteredFaceResponse> addFace(
            Authentication authentication,
            @RequestBody RegisteredFaceRequest request) {
        String userId = authentication.getName();
        return ResponseEntity.ok(faceService.addFace(userId, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> removeFace(Authentication authentication, @PathVariable Long id) {
        String userId = authentication.getName();
        faceService.removeFace(userId, id);
        return ResponseEntity.ok().build();
    }
}
