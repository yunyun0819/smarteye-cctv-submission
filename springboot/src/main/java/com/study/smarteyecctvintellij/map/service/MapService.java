package com.study.smarteyecctvintellij.map.service;

import com.study.smarteyecctvintellij.map.mapper.MapMapper;
import com.study.smarteyecctvintellij.map.vo.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class MapService {

    private final MapMapper mapMapper;

    // ── 도면 목록 조회 ──────────────────────────────────────────
    public List<MapFloorResponse> getFloors(String userId) {
        return mapMapper.selectFloorsByUserId(userId).stream()
                .map(this::toFloorResponse)
                .collect(Collectors.toList());
    }

    // ── 도면 생성 ────────────────────────────────────────────────
    @Transactional
    public MapFloorResponse createFloor(String userId, MapFloorRequest request) {
        int order = mapMapper.countFloorsByUserId(userId); // 현재 도면 수를 순서로 사용

        MapFloorVO vo = new MapFloorVO();
        vo.setUId(userId);
        vo.setMfName(request.getName());
        vo.setMfOrder(order);
        vo.setMfImagePath(request.getImageDataUrl());
        mapMapper.insertFloor(vo);

        return toFloorResponse(vo);
    }

    // ── 소유권 검증 — 다른 사용자의 도면을 id만으로 조회/수정/삭제하지 못하도록 ──
    private MapFloorVO getOwnedFloor(Long mfId, String userId) {
        MapFloorVO vo = mapMapper.selectFloorById(mfId);
        if (vo == null || !vo.getUId().equals(userId)) {
            throw new RuntimeException("Floor not found: " + mfId);
        }
        return vo;
    }

    // ── 도면 수정 (이름 / 이미지) ──────────────────────────────
    @Transactional
    public MapFloorResponse updateFloor(String userId, Long mfId, MapFloorRequest request) {
        MapFloorVO vo = getOwnedFloor(mfId, userId);

        vo.setMfName(request.getName());
        vo.setMfImagePath(request.getImageDataUrl());
        mapMapper.updateFloor(vo);

        return toFloorResponse(vo);
    }

    // ── 도면 삭제 (배치 정보는 CASCADE로 자동 삭제) ─────────────
    @Transactional
    public void deleteFloor(String userId, Long mfId) {
        getOwnedFloor(mfId, userId);
        mapMapper.deleteFloor(mfId);
    }

    // ── 카메라 배치 조회 ─────────────────────────────────────────
    public List<MapPlacementRequest.PlacementItem> getPlacements(String userId, Long mfId) {
        getOwnedFloor(mfId, userId);
        return mapMapper.selectPlacementsByFloorId(mfId).stream()
                .map(this::toPlacementItem)
                .collect(Collectors.toList());
    }

    // ── 카메라 배치 일괄 저장 (기존 삭제 후 재삽입) ───────────────
    @Transactional
    public void savePlacements(String userId, Long mfId, List<MapPlacementRequest.PlacementItem> items) {
        getOwnedFloor(mfId, userId);
        mapMapper.deletePlacementsByFloorId(mfId);

        if (items == null || items.isEmpty()) return;

        for (MapPlacementRequest.PlacementItem item : items) {
            MapPlacementVO vo = new MapPlacementVO();
            vo.setMfId(mfId);
            vo.setCId(item.getCameraId());
            vo.setMpX(item.getX());
            vo.setMpY(item.getY());
            vo.setMpRotation(item.getRotation() != null ? item.getRotation() : 0f);
            mapMapper.insertPlacement(vo);
        }
    }

    // ── 변환 헬퍼 ────────────────────────────────────────────────

    private MapFloorResponse toFloorResponse(MapFloorVO vo) {
        MapFloorResponse res = new MapFloorResponse();
        res.setId(vo.getMfId());
        res.setName(vo.getMfName());
        res.setOrder(vo.getMfOrder());
        res.setImageDataUrl(vo.getMfImagePath());
        return res;
    }

    private MapPlacementRequest.PlacementItem toPlacementItem(MapPlacementVO vo) {
        MapPlacementRequest.PlacementItem item = new MapPlacementRequest.PlacementItem();
        item.setCameraId(vo.getCId());
        item.setX(vo.getMpX());
        item.setY(vo.getMpY());
        item.setRotation(vo.getMpRotation());
        return item;
    }
}
