import {
  CAMERAS, EVENTS, VEHICLES, BLACKLIST, REGULAR_VEHICLES,
  PERSON_DATA, VEHICLE_DATA, AI_DETECTIONS,
  USERS, CAMERA_UTILIZATION,
} from '../data/mockData'

export const cameraApi = {
  getAll:  ()     => Promise.resolve([...CAMERAS]),
  getById: (id)   => Promise.resolve(CAMERAS.find(c => c.id === id) ?? null),
  add: (data) => {
    const newCam = { ...data, id: Math.max(...CAMERAS.map(c => c.id)) + 1 }
    CAMERAS.push(newCam)
    return Promise.resolve(newCam)
  },
  update: (id, data) => {
    const idx = CAMERAS.findIndex(c => c.id === id)
    if (idx !== -1) Object.assign(CAMERAS[idx], data)
    return Promise.resolve({ ...CAMERAS[idx] })
  },
  remove: (id) => {
    const idx = CAMERAS.findIndex(c => c.id === id)
    if (idx !== -1) CAMERAS.splice(idx, 1)
    return Promise.resolve({ success: true })
  },
  setStatus: (id, online) => {
    const idx = CAMERAS.findIndex(c => c.id === id)
    if (idx !== -1) CAMERAS[idx].status = online ? 'ONLINE' : 'OFFLINE'
    return Promise.resolve({ success: true })
  },
}

export const eventApi = {
  getAll:          ()         => Promise.resolve(EVENTS),
  getByCamera:     (cameraId) => Promise.resolve(EVENTS.filter(e => e.cameraId === cameraId)),
  getBySeverity:   (severity) => Promise.resolve(EVENTS.filter(e => e.severity === severity)),
  getMonthlyCount: ()         => {
    const ym = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
    return Promise.resolve(EVENTS.filter(e => e.date?.startsWith(ym)).length)
  },
}

export const vehicleApi = {
  getAll:              ()     => Promise.resolve(VEHICLES),
  getBlacklist:        ()     => Promise.resolve(BLACKLIST),
  addToBlacklist:      (data) => Promise.resolve({ ...data, id: Date.now(), hits: 0 }),
  removeFromBlacklist: (id)   => Promise.resolve({ success: true }),
  searchByPlate:       (q)    => Promise.resolve(VEHICLES.filter(v => v.plate.includes(q))),
  getRegular:          ()     => Promise.resolve(REGULAR_VEHICLES),
  addToRegular:        (data) => Promise.resolve({ ...data, id: Date.now() }),
  removeFromRegular:   (id)   => Promise.resolve({ success: true }),
}

export const analysisApi = {
  getDetections:  () => Promise.resolve(AI_DETECTIONS),
  getPersonData:  () => Promise.resolve(PERSON_DATA),
  getVehicleData: () => Promise.resolve(VEHICLE_DATA),
  getUtilization: () => Promise.resolve(CAMERA_UTILIZATION),
  getAvgAccuracy: () => {
    if (!AI_DETECTIONS.length) return Promise.resolve(null)
    const avg = AI_DETECTIONS.reduce((s, d) => s + d.confidence, 0) / AI_DETECTIONS.length
    return Promise.resolve(parseFloat(avg.toFixed(1)))
  },
}

export const userApi = {
  getAll: () => Promise.resolve(USERS),
}

// ── Map / Floor mock data ──
let MAP_FLOORS = [
  { id: 1, name: '1층', imageDataUrl: null },
  { id: 2, name: '2층', imageDataUrl: null },
]
let MAP_PLACEMENTS = {}
let nextFloorId = 3

export const mapApi = {
  getFloors: () => Promise.resolve(MAP_FLOORS.map(f => ({ ...f }))),
  saveFloor: (data) => {
    const saved = { ...data, id: nextFloorId++ }
    MAP_FLOORS.push(saved)
    return Promise.resolve({ ...saved })
  },
  updateFloor: (id, data) => {
    const idx = MAP_FLOORS.findIndex(f => f.id === id)
    if (idx !== -1) Object.assign(MAP_FLOORS[idx], data)
    return Promise.resolve({ ...MAP_FLOORS[idx] })
  },
  deleteFloor: (id) => {
    MAP_FLOORS = MAP_FLOORS.filter(f => f.id !== id)
    delete MAP_PLACEMENTS[id]
    return Promise.resolve({ success: true })
  },
  getPlacements: (floorId) => Promise.resolve(MAP_PLACEMENTS[floorId] ? [...MAP_PLACEMENTS[floorId]] : []),
  savePlacements: (floorId, items) => {
    MAP_PLACEMENTS[floorId] = [...items]
    return Promise.resolve({ success: true })
  },
}

// 알림 설정은 백엔드 없이도 미리보기가 가능하도록 세션 내 메모리에 보관
let MOCK_NOTIFICATION_SETTINGS = {}

export const notificationApi = {
  getTodayCount: () => {
    const today = new Date().toISOString().slice(0, 10)
    return Promise.resolve(EVENTS.filter(e => e.date === today).length)
  },
  getTodayPriorityCounts: () => Promise.resolve({
    low: 0, medium: 0, high: 0, critical: 0,
  }),
  getSettings: () => Promise.resolve(
    Object.entries(MOCK_NOTIFICATION_SETTINGS).map(([notificationType, enabled]) => ({ notificationType, enabled }))
  ),
  updateSettings: (settings) => {
    MOCK_NOTIFICATION_SETTINGS = { ...MOCK_NOTIFICATION_SETTINGS, ...settings }
    return Promise.resolve({ success: true })
  },
}

// ── 이벤트 담당자 API 연동 준비 ───────────────────────────────────
const MOCK_AI_EVENTS = [
  { el_event_id: 1, el_event_title: '낙상 감지',    el_location_name: '정문',   el_status: '확인 완료', el_detected_at: '2026-07-01T13:02:00' },
  { el_event_id: 2, el_event_title: '침입 감지',    el_location_name: '후문',   el_status: '확인 중',   el_detected_at: '2026-07-01T12:31:00' },
  { el_event_id: 3, el_event_title: '연기 감지',    el_location_name: '창고',   el_status: '출동 완료', el_detected_at: '2026-07-01T11:44:00' },
  { el_event_id: 4, el_event_title: '이상행동 감지', el_location_name: '로비',  el_status: '확인 완료', el_detected_at: '2026-07-01T10:15:00' },
  { el_event_id: 5, el_event_title: '무단 침입',    el_location_name: '서버룸', el_status: '확인 중',   el_detected_at: '2026-07-01T09:30:00' },
]

export const eventLogApi = {
  getTodaySeverityCounts: () => Promise.resolve(null),
  getRecentAiEvents:      () => Promise.resolve(MOCK_AI_EVENTS),
}

export const myPageApi = {
  getStorageDays: () => Promise.resolve(30),
  getAiStatus: () => Promise.resolve({
    ai_server:      'online',
    device:         'cpu',
    models: { sgd_regressor: 'loaded', yolov8: 'unloaded' },
    gpu:            { available: false },
    active_cameras: 0,
  }),
  // 최근 7일 일자별 이벤트 발생 건수 — 요일(일~토)별 고정 예시 값
  getWeeklyEvents: () => {
    const COUNT_BY_DAY = [12, 15, 18, 21, 10, 35, 19] // 일 월 화 수 목 금 토
    const rows = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      rows.push({
        date:  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
        count: COUNT_BY_DAY[d.getDay()],
      })
    }
    return Promise.resolve(rows)
  },
}
