/**
 * [김도희] API 모듈 진입점
 *
 * - camera/vehicle/analysis/user/map → mock 또는 real (VITE_USE_MOCK)
 * - eventApi (index) → Dashboard/마이페이지 호환용 mock·real
 * - eventApi.js → 이벤트 로그 파트 전용 (EventLog.jsx에서 직접 import)
 */
import * as mock from './mock'
import * as real from './real'

const useMock = import.meta.env.VITE_USE_MOCK === 'true'

export const cameraApi        = real.cameraApi
export const faceApi          = real.faceApi // 등록 인물(안면 인식)은 실제 백엔드 전용
export const eventApi         = {
  ...(useMock ? mock.eventApi : real.eventApi),
  // 마이페이지 "이번 달 이벤트"는 실제 DB(notifications) 기준 검증이 필요하므로 mock 모드에서도 항상 실제 백엔드 사용
  // (mock EVENTS는 날짜가 고정 하드코딩되어 있어 당월이 지나면 항상 0건으로 집계됨)
  getMonthlyCount: real.eventApi.getMonthlyCount,
}
export const vehicleApi       = real.vehicleApi // 차량 통합 관리(출입기록/정기차량/블랙리스트)는 실제 백엔드 전용
export const analysisApi      = real.analysisApi // 통계 리포트(Reports.jsx)/AI분석/대시보드는 실제 백엔드 전용
export const userApi          = useMock ? mock.userApi          : real.userApi
export const mapApi           = real.mapApi
export const notificationApi  = {
  ...(useMock ? mock.notificationApi : real.notificationApi),
  // 알림 설정(토글)은 실제 DB에 저장되고 알림 발송 여부를 좌우해야 하므로 mock 모드에서도 항상 실제 백엔드 사용
  // (mock.notificationApi의 getSettings/updateSettings는 새로고침하면 사라지는 메모리상 값이라 설정 검증에 쓸 수 없음)
  getSettings: real.notificationApi.getSettings,
  updateSettings: real.notificationApi.updateSettings,
  // 테스트 알림은 실제 벨 알림/SSE로 도착하는지 확인하는 기능이라 mock 모드에서도 항상 실제 백엔드로 전송
  sendTest: real.notificationApi.sendTest,
  // 마이페이지 "오늘 AI 탐지"도 실제 DB(notifications) 기준 검증이 필요하므로 mock 모드에서도 항상 실제 백엔드 사용
  // (mock EVENTS는 날짜가 고정 하드코딩되어 있어 오늘 날짜와 일치하지 않으면 항상 0건으로 집계됨)
  getTodayCount: real.notificationApi.getTodayCount,
  // 안읽은 알림 배지·지도 이벤트 마커도 실제 notifications 테이블 기준이라 mock에는 대응 데이터가 없음
  getUnreadCount: real.notificationApi.getUnreadCount,
  getRecentWithCamera: real.notificationApi.getRecentWithCamera,
}
export const eventLogApi      = {
  ...(useMock ? mock.eventLogApi : real.eventLogApi),
  // 마이페이지 "오늘 위험도 현황"은 실제 DB(event_log) 기준 검증이 필요하므로 mock 모드에서도 항상 실제 백엔드 사용
  getTodaySeverityCounts: real.eventLogApi.getTodaySeverityCounts,
  // 마이페이지 "AI 이벤트 이력"도 실제 DB 기준 검증이 필요하므로 mock 모드에서도 항상 실제 백엔드 사용
  // (mock MOCK_AI_EVENTS는 날짜가 2026-07-01로 고정 하드코딩되어 있어 실제 계정/카메라와 무관하게 항상 동일한 가짜 데이터가 나옴)
  getRecentAiEvents: real.eventLogApi.getRecentAiEvents,
}
export const myPageApi        = {
  ...(useMock ? mock.myPageApi : real.myPageApi),
  // 최근 7일 이벤트 그래프·계정 정보는 mock 모드에서도 실제 DB(users/event_log) 데이터 사용
  getWeeklyEvents:     real.myPageApi.getWeeklyEvents,
  getLoginHistory:     real.myPageApi.getLoginHistory,
  getProfile:          real.myPageApi.getProfile,
  updateProfile:       real.myPageApi.updateProfile,
  updatePassword:      real.myPageApi.updatePassword,
  uploadProfileImage:  real.myPageApi.uploadProfileImage,
  withdrawAccount:     real.myPageApi.withdrawAccount,
}
export const qnaApi           = real.qnaApi
export const noticeApi        = real.noticeApi
export const emergencyApi     = real.emergencyApi // 응급 사건 추적은 실제 백엔드 전용
