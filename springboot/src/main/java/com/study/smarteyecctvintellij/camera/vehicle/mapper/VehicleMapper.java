package com.study.smarteyecctvintellij.camera.vehicle.mapper;

import com.study.smarteyecctvintellij.camera.vehicle.vo.RegularVehicleVO;
import com.study.smarteyecctvintellij.camera.vehicle.vo.VehicleBlacklistVO;
import com.study.smarteyecctvintellij.camera.vehicle.vo.VehicleEntryLogVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface VehicleMapper {

    List<VehicleEntryLogVO> selectEntryLogsByUserId(@Param("userId") String userId, @Param("plate") String plate);

    List<VehicleBlacklistVO> selectBlacklistByUserId(String userId);
    VehicleBlacklistVO selectBlacklistByUserIdAndPlate(@Param("userId") String userId, @Param("plate") String plate);
    int insertBlacklist(VehicleBlacklistVO vo);
    int deleteBlacklistByIdAndUserId(@Param("id") Long id, @Param("userId") String userId);
    int incrementBlacklistHitCount(@Param("userId") String userId, @Param("plate") String plate);

    List<RegularVehicleVO> selectRegularByUserId(String userId);
    RegularVehicleVO selectRegularByUserIdAndPlate(@Param("userId") String userId, @Param("plate") String plate);
    int insertRegular(RegularVehicleVO vo);
    int deleteRegularByIdAndUserId(@Param("id") Long id, @Param("userId") String userId);
}
