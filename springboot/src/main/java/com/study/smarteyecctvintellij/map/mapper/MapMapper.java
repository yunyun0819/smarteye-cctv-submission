package com.study.smarteyecctvintellij.map.mapper;

import com.study.smarteyecctvintellij.map.vo.MapFloorVO;
import com.study.smarteyecctvintellij.map.vo.MapPlacementVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface MapMapper {

    // ── 도면(Floor) ──────────────────────────────────────────────
    List<MapFloorVO> selectFloorsByUserId(String userId);
    int countFloorsByUserId(String userId);
    MapFloorVO selectFloorById(Long mfId);
    int insertFloor(MapFloorVO vo);
    int updateFloor(MapFloorVO vo);
    int deleteFloor(Long mfId);

    // ── 카메라 배치(Placement) ────────────────────────────────────
    List<MapPlacementVO> selectPlacementsByFloorId(Long mfId);
    int insertPlacement(MapPlacementVO vo);
    int deletePlacementsByFloorId(Long mfId);
}
