package com.study.smarteyecctvintellij.analysis.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Mapper
public interface AnalysisMapper {

    List<Map<String, Object>> selectHourlyPersonCounts(@Param("userId") String userId,
                                                        @Param("startDate") LocalDateTime startDate,
                                                        @Param("endDate") LocalDateTime endDate);

    List<Map<String, Object>> selectHourlyVehicleCounts(@Param("userId") String userId,
                                                         @Param("startDate") LocalDateTime startDate,
                                                         @Param("endDate") LocalDateTime endDate);

    List<Map<String, Object>> selectCameraUtilization(@Param("userId") String userId,
                                                       @Param("startDate") LocalDateTime startDate,
                                                       @Param("endDate") LocalDateTime endDate);

    List<Map<String, Object>> selectRecentDetections(@Param("userId") String userId, @Param("limit") int limit);
}
