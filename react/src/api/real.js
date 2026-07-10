/**
 * 실 API 연동 모듈 (카메라/차량/분석 등 — 타 팀 담당)
 * [김도희] eventApi는 src/api/eventApi.js 로 분리됨 (index.js에서 별도 export)
 */
import { api } from './Http'

export const cameraApi = {
  getAll:       ()           => api.get('/api/cameras').then(r => r.data),
  getById:      (id)         => api.get(`/api/cameras/${id}`).then(r => r.data),
  add:          (data)       => api.post('/api/cameras', data).then(r => r.data),
  update:       (id, data)   => api.put(`/api/cameras/${id}`, data).then(r => r.data),
  remove:       (id)         => api.delete(`/api/cameras/${id}`).then(r => r.data),
  setStatus:    (id, online) => api.patch(`/api/cameras/${id}/status`, { status: online ? 'ONLINE' : 'OFFLINE' }).then(r => r.data),
  markError:    (id)         => api.patch(`/api/cameras/${id}/status`, { status: 'ERROR' }).then(r => r.data),
  getLprLatest: ()           => api.get('/api/cameras/lpr/latest').then(r => r.data),
  // CCTV 타일 오버레이용 최신 AI 검출 박스 {cameraId: {boxes:[{x,y,w,h,label,kind,alert}], ts}}
  getDetectionsLatest: ()    => api.get('/api/cameras/detections/latest').then(r => r.data),
  updateAiConfig: (id, caType, caNumber, config) =>
    api.patch(`/api/cameras/${id}/ai-config`, { caType, caNumber, config }).then(r => r.data),
}

/** 안면 인식 등록 인물 관리 (camera_registered_face) — 임베딩은 FastAPI가 비동기 계산(status로 확인) */
export const faceApi = {
  getAll: ()     => api.get('/api/faces').then(r => r.data),
  add:    (data) => api.post('/api/faces', data).then(r => r.data), // { personName, imageBase64 }
  remove: (id)   => api.delete(`/api/faces/${id}`).then(r => r.data),
}

/** @deprecated Dashboard 호환용 — EventLog는 eventApi.js 사용 */
export const eventApi = {
  getAll:          ()         => api.get('/api/events').then(r => r.data),
  getByCamera:     (cameraId) => api.get('/api/events', { params: { cameraId } }).then(r => r.data),
  getBySeverity:   (severity) => api.get('/api/events', { params: { severity } }).then(r => r.data),
  getMonthlyCount: ()         => api.get('/api/notifications/count/monthly').then(r => r.data?.data ?? 0),
}

export const vehicleApi = {
  getAll:              ()     => api.get('/api/vehicles').then(r => r.data),
  getBlacklist:        ()     => api.get('/api/vehicles/blacklist').then(r => r.data),
  addToBlacklist:      (data) => api.post('/api/vehicles/blacklist', data).then(r => r.data),
  removeFromBlacklist: (id)   => api.delete(`/api/vehicles/blacklist/${id}`).then(r => r.data),
  searchByPlate:       (q)    => api.get('/api/vehicles', { params: { plate: q } }).then(r => r.data),
  getRegular:          ()     => api.get('/api/vehicles/regular').then(r => r.data),
  addToRegular:        (data) => api.post('/api/vehicles/regular', data).then(r => r.data),
  removeFromRegular:   (id)   => api.delete(`/api/vehicles/regular/${id}`).then(r => r.data),
}

export const analysisApi = {
  getDetections:  ()             => api.get('/api/analysis/detections').then(r => r.data),
  getPersonData:  (period='day') => api.get('/api/analysis/persons', { params: { period } }).then(r => r.data),
  getVehicleData: (period='day') => api.get('/api/analysis/vehicles', { params: { period } }).then(r => r.data),
  getUtilization: (period='day') => api.get('/api/analysis/utilization', { params: { period } }).then(r => r.data),
  getAvgAccuracy: () => api.get('/api/analysis/detections').then(r => {
    const data = r.data
    if (!data?.length) return null
    return parseFloat((data.reduce((s, d) => s + d.confidence, 0) / data.length).toFixed(1))
  }),
  // GET /api/analysis/export — 리포트 CSV Blob
  exportCsv: (period='day') => api.get('/api/analysis/export', {
    params: { period },
    responseType: 'blob',
  }).then(res => res.data),
}

export const userApi = {
  getAll: () => api.get('/api/users').then(r => r.data),
}

export const mapApi = {
  getFloors:      ()              => api.get('/api/map/floors').then(r => r.data),
  saveFloor:      (data)          => api.post('/api/map/floors', data).then(r => r.data),
  updateFloor:    (id, data)      => api.put(`/api/map/floors/${id}`, data).then(r => r.data),
  deleteFloor:    (id)            => api.delete(`/api/map/floors/${id}`).then(r => r.data),
  getPlacements:  (floorId)       => api.get(`/api/map/floors/${floorId}/placements`).then(r => r.data),
  savePlacements: (floorId, items) => api.post(`/api/map/floors/${floorId}/placements`, { items }).then(r => r.data),
}

export const notificationApi = {
  getTodayCount:          () => api.get('/api/notifications/count/today').then(r => r.data?.data ?? 0),
  getTodayPriorityCounts: () => api.get('/api/notifications/count/today/priority').then(r => r.data?.data ?? {}),
  getUnreadCount:         () => api.get('/api/notifications/unread').then(r => r.data?.data ?? 0),
  getSettings:            () => api.get('/api/notifications/settings').then(r => r.data?.data ?? []),
  updateSettings:         (settings) => api.put('/api/notifications/settings', settings).then(r => r.data),
  sendTest:               (items, channels) => api.post('/api/notifications/test', { items, channels }).then(r => r.data),
  // 지도 "이벤트 위치 표시" 전용 - 안읽음 우선이 아닌 순수 최신순 (일반 목록 API는 미확인 알림이 상단 고정이라
  // 오래된 미확인 알림이 많으면 방금 발생한 이벤트가 지도에 표시되지 않는 문제가 있었음)
  getRecentWithCamera:    (limit = 30) => api.get('/api/notifications/recent', { params: { limit } }).then(r => r.data?.data ?? []),
}

export const eventLogApi = {
  getTodaySeverityCounts: () => api.get('/api/events/count/today/severity').then(r => r.data?.data ?? null),
  // 마이페이지 "AI 이벤트 이력" — 전용 /recent 엔드포인트가 백엔드에 없어 기존 목록 조회를 재사용,
  // el_* 필드명은 이 위젯이 기대하는 옛 event_log 테이블 컬럼명 형태에 맞춰 매핑
  getRecentAiEvents:      () => api.get('/api/events', { params: { page: 0, size: 5 } }).then(r => {
    const events = r.data?.data?.events ?? []
    return events.map(e => ({
      el_event_id: e.id,
      el_event_title: e.label,
      el_location_name: e.camera,
      el_status: e.status,
      el_detected_at: `${e.date}T${e.time}`,
    }))
  }),
}

export const myPageApi = {
  getStorageDays:  () => api.get('/api/mypage/storage-days').then(r => r.data?.data ?? null),
  getAiStatus:     () => api.get('/api/mypage/ai-status').then(r => r.data?.data ?? null),
  getWeeklyEvents: () => api.get('/api/mypage/weekly-events').then(r => r.data?.data ?? []),
  getLoginHistory: () => api.get('/api/mypage/login-history').then(r => r.data?.data ?? []),
  getProfile:      () => api.get('/api/mypage/profile').then(r => r.data?.data ?? null),
  updateProfile:   (profile)  => api.put('/api/mypage/profile', profile).then(r => r.data),
  updatePassword:  (payload)  => api.put('/api/mypage/password', payload).then(r => r.data),
  uploadProfileImage: (formData) => api.post('/api/mypage/profile-image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data),
  withdrawAccount: (password) => api.delete('/api/mypage/account', { data: { password } }).then(r => r.data),
}

// 1:1 문의 - 일반 사용자용 (등록·내 문의 조회). 관리자용 전체 조회/답변은 admin.js의 adminApi(getQnAList 등) 사용
export const qnaApi = {
  create:  (payload) => api.post('/api/qna', payload).then(r => r.data),
  getMine: ()         => api.get('/api/qna/mine').then(r => r.data?.data ?? []),
}

// 공지/메세지 - 일반 사용자용 조회 전용. 작성·수정·삭제는 admin.js의 adminApi(getNoticeList 등) 사용
export const noticeApi = {
  getNotices:  () => api.get('/api/notices/notice').then(r => r.data?.data ?? []),
  getMessages: () => api.get('/api/notices/message').then(r => r.data?.data ?? []),
}

// 응급 사건 추적 (낙상/발작/장시간낙상/의식불명) - 사건 목록·동선 이력·사건 종료
export const emergencyApi = {
  getCases:               ()               => api.get('/api/emergency/cases').then(r => r.data?.data ?? []),
  // 알림 상세 모달용 - 해당 알림에 연결된(또는 진행 중인) 사건, 없으면 null
  getCaseForNotification: (notificationId) => api.get(`/api/emergency/cases/for-notification/${notificationId}`).then(r => r.data?.data ?? null),
  getHistory:             (caseId)         => api.get(`/api/emergency/cases/${caseId}/history`).then(r => r.data?.data ?? []),
  resolve:                (caseId)         => api.patch(`/api/emergency/cases/${caseId}/resolve`).then(r => r.data),
}
