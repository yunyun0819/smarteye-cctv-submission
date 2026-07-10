import { buildCameraAi, buildAiModelLabel } from './cameraTypes'

// 카메라별 기본 속성 + 선택된 AI 옵션 id 목록(camera_ai 생성용 원본 데이터)
const CAMERA_SPECS = [
  { id: 1,  name: '정문 입구 01',  location: '1층 정문',      security_level: 1, persons: 12, plate: '경기 33 러 4567', alert: false, color: '#00d4ff', status: 'ONLINE',  ip: '192.168.1.101', cameraType: 'entrance', aiOptionIds: ['count', 'face'],            registeredAt: '2025-12-01T09:00:00', storageTime: 30 },
  { id: 2,  name: '로비 A',        location: '1층 로비',      security_level: 1, persons: 12, plate: null,              alert: false, color: '#10b981', status: 'ONLINE',  ip: '192.168.1.102', cameraType: 'indoor',   aiOptionIds: ['customer_count', 'crowd'],  registeredAt: '2025-12-01T09:00:00', storageTime: 30 },
  { id: 3,  name: '서측 주차장',   location: 'B1 서측',       security_level: 1, persons: 0,  plate: '서울 88 가 1234', alert: true,  color: '#f59e0b', status: 'ONLINE',  ip: '192.168.1.103', cameraType: 'parking',  aiOptionIds: ['lpr', 'blacklist'],         registeredAt: '2025-12-02T09:00:00', storageTime: 60 },
  { id: 4,  name: '후문 출구',     location: '1층 후문',      security_level: 2, persons: 2,  plate: '경기 22 나 9012', alert: false, color: '#8b5cf6', status: 'ONLINE',  ip: '192.168.1.104', cameraType: 'entrance', aiOptionIds: ['count', 'intrusion_in'],    registeredAt: '2025-12-02T09:00:00', storageTime: 30 },
  { id: 5,  name: '정문 입구 02',  location: '1층 정문',      security_level: 1, persons: 5,  plate: null,              alert: false, color: '#00d4ff', status: 'ONLINE',  ip: '192.168.1.105', cameraType: 'entrance', aiOptionIds: ['count'],                    registeredAt: '2025-12-03T09:00:00', storageTime: 30 },
  { id: 6,  name: '서버룸',        location: '3층 서버룸',    security_level: 3, persons: 0,  plate: null,              alert: false, color: '#64748b', status: 'OFFLINE', ip: '192.168.1.106', cameraType: 'indoor',   aiOptionIds: ['abnormal', 'fire'],         registeredAt: '2025-12-03T09:00:00', storageTime: 90 },
  { id: 7,  name: '동측 복도',     location: '2층 동측',      security_level: 1, persons: 3,  plate: null,              alert: false, color: '#10b981', status: 'ONLINE',  ip: '192.168.1.107', cameraType: 'indoor',   aiOptionIds: ['customer_count', 'abnormal'], registeredAt: '2025-12-04T09:00:00', storageTime: 30 },
  { id: 8,  name: '지하 주차장 A', location: 'B1 A구역',      security_level: 1, persons: 0,  plate: '서울 11 나 5678', alert: false, color: '#f59e0b', status: 'ONLINE',  ip: '192.168.1.108', cameraType: 'parking',  aiOptionIds: ['lpr', 'entry_log'],         registeredAt: '2025-12-04T09:00:00', storageTime: 60 },
  { id: 9,  name: '지하 주차장 B', location: 'B1 B구역',      security_level: 1, persons: 0,  plate: null,              alert: false, color: '#f59e0b', status: 'ONLINE',  ip: '192.168.1.109', cameraType: 'parking',  aiOptionIds: ['lpr'],                      registeredAt: '2025-12-05T09:00:00', storageTime: 60 },
  { id: 10, name: '비상구 01',     location: '2층 비상구',    security_level: 2, persons: 0,  plate: null,              alert: false, color: '#64748b', status: 'ONLINE',  ip: '192.168.1.110', cameraType: 'outdoor',  aiOptionIds: ['intrusion'],                registeredAt: '2025-12-05T09:00:00', storageTime: 30 },
  { id: 11, name: '비상구 02',     location: '3층 비상구',    security_level: 2, persons: 0,  plate: null,              alert: false, color: '#64748b', status: 'ONLINE',  ip: '192.168.1.111', cameraType: 'outdoor',  aiOptionIds: ['intrusion'],                registeredAt: '2025-12-06T09:00:00', storageTime: 30 },
  { id: 12, name: '옥상',          location: '옥상',          security_level: 3, persons: 0,  plate: null,              alert: false, color: '#64748b', status: 'ERROR',   ip: '192.168.1.112', cameraType: 'outdoor',  aiOptionIds: ['night', 'intrusion'],       registeredAt: '2025-12-06T09:00:00', storageTime: 90 },
  { id: 13, name: '1층 홀',        location: '1층 홀',        security_level: 1, persons: 8,  plate: null,              alert: false, color: '#10b981', status: 'ONLINE',  ip: '192.168.1.113', cameraType: 'indoor',   aiOptionIds: ['customer_count', 'crowd'],  registeredAt: '2025-12-07T09:00:00', storageTime: 30 },
  { id: 14, name: '2층 복도',      location: '2층 복도',      security_level: 1, persons: 4,  plate: null,              alert: false, color: '#10b981', status: 'ONLINE',  ip: '192.168.1.114', cameraType: 'indoor',   aiOptionIds: ['customer_count'],           registeredAt: '2025-12-07T09:00:00', storageTime: 30 },
  { id: 15, name: '창고 01',       location: '1층 창고',      security_level: 3, persons: 0,  plate: null,              alert: false, color: '#64748b', status: 'OFFLINE', ip: '192.168.1.115', cameraType: 'indoor',   aiOptionIds: ['abnormal'],                 registeredAt: '2025-12-08T09:00:00', storageTime: 90 },
  { id: 16, name: '외부 경비초소', location: '외부 경비초소', security_level: 1, persons: 1, plate: null,              alert: false, color: '#00d4ff', status: 'ONLINE',  ip: '192.168.1.116', cameraType: 'outdoor',  aiOptionIds: ['night', 'loitering'],       registeredAt: '2025-12-08T09:00:00', storageTime: 30 },
]

// camera 테이블 — u_id/u_account_type은 데모 기업 계정으로 통일
export const CAMERAS = CAMERA_SPECS.map(({ aiOptionIds, ...cam }) => {
  const aiOptions = Object.fromEntries(aiOptionIds.map(id => [id, true]))
  return {
    ...cam,
    rtsp: `rtsp://${cam.ip}:554/stream`,
    u_id: 'demo@company.com',
    u_account_type: 'CORPORATE',
    aiModel: buildAiModelLabel(cam.cameraType, aiOptions),
    cameraAi: buildCameraAi(cam.cameraType, aiOptions),
  }
})

// 이벤트 로그 mock — severity: normal/caution/warning/danger (위험 점수 4단계 API 코드)
export const EVENTS = [
  { id: 1,  type: 'person',  color: '#00d4ff', label: '새로운 사람 감지',                camera: '정문 입구 01',  cameraId: 1,  time: '14:31:58', date: '2026-06-05', severity: 'normal' },
  { id: 2,  type: 'vehicle', color: '#10b981', label: '차량 입차: 경기 33 러 4567',     camera: '정문 입구 01',  cameraId: 1,  time: '14:31:55', date: '2026-06-05', severity: 'normal' },
  { id: 3,  type: 'alert',   color: '#ef4444', label: '블랙리스트 차량: 서울 88 가 1234', camera: '서측 주차장',  cameraId: 3,  time: '14:31:40', date: '2026-06-05', severity: 'danger' },
  { id: 4,  type: 'person',  color: '#00d4ff', label: '사람 감지 (12명)',                camera: '로비 A',        cameraId: 2,  time: '14:31:32', date: '2026-06-05', severity: 'normal' },
  { id: 5,  type: 'vehicle', color: '#10b981', label: '차량 출차: 경기 11 마 5678',     camera: '후문 출구',     cameraId: 4,  time: '14:30:55', date: '2026-06-05', severity: 'normal' },
  { id: 6,  type: 'alert',   color: '#f59e0b', label: '이상 접근 탐지',                 camera: '서버룸',        cameraId: 6,  time: '14:30:20', date: '2026-06-05', severity: 'warning' },
  { id: 7,  type: 'person',  color: '#00d4ff', label: '인원 증가 감지 (12명)',           camera: '정문 입구 01',  cameraId: 1,  time: '14:29:48', date: '2026-06-05', severity: 'normal' },
  { id: 8,  type: 'alert',   color: '#ef4444', label: '야간 무단 침입 감지',             camera: '동측 복도',     cameraId: 7,  time: '14:28:33', date: '2026-06-05', severity: 'danger' },
  { id: 9,  type: 'vehicle', color: '#10b981', label: '차량 입차: 서울 11 나 5678',     camera: '지하 주차장 A', cameraId: 8,  time: '14:27:15', date: '2026-06-05', severity: 'normal' },
  { id: 10, type: 'alert',   color: '#f59e0b', label: '장기 체류 인원 감지 (30분)',      camera: '1층 홀',        cameraId: 13, time: '14:25:00', date: '2026-06-05', severity: 'caution' },
  { id: 11, type: 'person',  color: '#00d4ff', label: '사람 감지 (4명)',                 camera: '2층 복도',      cameraId: 14, time: '14:22:10', date: '2026-06-05', severity: 'normal' },
  { id: 12, type: 'vehicle', color: '#10b981', label: '차량 출차: 경기 77 다 2211',     camera: '정문 입구 02',  cameraId: 5,  time: '14:20:03', date: '2026-06-05', severity: 'normal' },
]

export const VEHICLES = [
  { id: 1,  time: '14:31:55', date: '2026-06-05', camera: '정문 입구 01',  cameraId: 1, plate: '경기 33 러 4567', status: 'entrance', isBlacklist: false },
  { id: 2,  time: '14:31:40', date: '2026-06-05', camera: '서측 주차장',   cameraId: 3, plate: '서울 88 가 1234', status: 'alert',    isBlacklist: true },
  { id: 3,  time: '14:30:55', date: '2026-06-05', camera: '후문 출구',     cameraId: 4, plate: '경기 11 마 5678', status: 'exit',     isBlacklist: false },
  { id: 4,  time: '14:28:12', date: '2026-06-05', camera: '정문 입구 01',  cameraId: 1, plate: '서울 33 가 9876', status: 'entrance', isBlacklist: false },
  { id: 5,  time: '14:25:44', date: '2026-06-05', camera: '서측 주차장',   cameraId: 3, plate: '인천 55 나 3344', status: 'exit',     isBlacklist: false },
  { id: 6,  time: '14:22:10', date: '2026-06-05', camera: '정문 입구 02',  cameraId: 5, plate: '경기 77 다 2211', status: 'entrance', isBlacklist: false },
  { id: 7,  time: '14:20:03', date: '2026-06-05', camera: '후문 출구',     cameraId: 4, plate: '서울 22 바 6677', status: 'exit',     isBlacklist: false },
  { id: 8,  time: '14:18:55', date: '2026-06-05', camera: '지하 주차장 A', cameraId: 8, plate: '서울 11 나 5678', status: 'entrance', isBlacklist: false },
  { id: 9,  time: '14:15:30', date: '2026-06-05', camera: '정문 입구 01',  cameraId: 1, plate: '경기 44 사 3344', status: 'alert',    isBlacklist: true },
  { id: 10, time: '14:12:00', date: '2026-06-05', camera: '서측 주차장',   cameraId: 3, plate: '인천 99 아 7788', status: 'exit',     isBlacklist: false },
]

export const BLACKLIST = [
  { id: 1, plate: '서울 88 가 1234', reason: '무단 침입 이력', addedDate: '2026-05-01', addedBy: '김보안', hits: 3 },
  { id: 2, plate: '경기 44 사 3344', reason: '도난 차량 신고', addedDate: '2026-05-15', addedBy: '이경비', hits: 1 },
  { id: 3, plate: '인천 11 나 9999', reason: '업무 방해',      addedDate: '2026-04-20', addedBy: '김보안', hits: 0 },
]

export const REGULAR_VEHICLES = [
  { id: 1, plate: '경기 33 러 4567', ownerName: '홍길동', memo: '101동 302호', addedDate: '2026-04-01', addedBy: '관리자' },
  { id: 2, plate: '서울 33 가 9876', ownerName: '김민수', memo: '상시출입 차량', addedDate: '2026-04-10', addedBy: '관리자' },
]

export const PERSON_DATA = [
  { time: '06시', value: 8  },
  { time: '07시', value: 15 },
  { time: '08시', value: 22 },
  { time: '09시', value: 45 },
  { time: '10시', value: 38 },
  { time: '11시', value: 52 },
  { time: '12시', value: 61 },
  { time: '13시', value: 48 },
  { time: '14시', value: 42 },
  { time: '15시', value: 55 },
  { time: '16시', value: 63 },
  { time: '17시', value: 58 },
  { time: '18시', value: 34 },
]

export const VEHICLE_DATA = [
  { time: '06시', entrance: 5,  exit: 2  },
  { time: '07시', entrance: 18, exit: 3  },
  { time: '08시', entrance: 28, exit: 5  },
  { time: '09시', entrance: 42, exit: 8  },
  { time: '10시', entrance: 18, exit: 22 },
  { time: '11시', entrance: 12, exit: 30 },
  { time: '12시', entrance: 25, exit: 18 },
  { time: '13시', entrance: 20, exit: 25 },
  { time: '14시', entrance: 15, exit: 32 },
  { time: '15시', entrance: 10, exit: 18 },
  { time: '16시', entrance: 8,  exit: 22 },
  { time: '17시', entrance: 5,  exit: 35 },
  { time: '18시', entrance: 3,  exit: 28 },
]

export const AI_DETECTIONS = [
  { id: 1, type: 'person',  camera: '정문 입구 01',  cameraId: 1,  confidence: 97.3, detail: '성인 남성 감지',          time: '14:31:58' },
  { id: 2, type: 'vehicle', camera: '정문 입구 01',  cameraId: 1,  confidence: 99.1, detail: '번호판: 경기 33 러 4567', time: '14:31:55' },
  { id: 3, type: 'anomaly', camera: '서측 주차장',   cameraId: 3,  confidence: 88.7, detail: '블랙리스트 차량 감지',    time: '14:31:40' },
  { id: 4, type: 'person',  camera: '로비 A',        cameraId: 2,  confidence: 95.2, detail: '성인 여성 감지',          time: '14:31:32' },
  { id: 5, type: 'anomaly', camera: '서버룸',         cameraId: 6,  confidence: 78.4, detail: '야간 출입 이상 감지',     time: '14:30:20' },
  { id: 6, type: 'vehicle', camera: '지하 주차장 A', cameraId: 8,  confidence: 96.8, detail: '번호판: 서울 11 나 5678', time: '14:27:15' },
  { id: 7, type: 'person',  camera: '1층 홀',         cameraId: 13, confidence: 92.4, detail: '다수 인원 감지 (8명)',    time: '14:25:00' },
  { id: 8, type: 'anomaly', camera: '동측 복도',     cameraId: 7,  confidence: 83.1, detail: '야간 무단 침입',          time: '14:28:33' },
]

export const USERS = [
  { id: 1, name: '김보안',   role: '관리자',   email: 'admin@smarteye.kr',   lastLogin: '2026-06-05 14:30', status: 'online'  },
  { id: 2, name: '이경비',   role: '운영자',   email: 'ops@smarteye.kr',     lastLogin: '2026-06-05 09:15', status: 'online'  },
  { id: 3, name: '박모니터', role: '모니터링', email: 'monitor@smarteye.kr', lastLogin: '2026-06-04 18:00', status: 'offline' },
]

export const CAMERA_UTILIZATION = [
  { name: '정문 입구 01',  detections: 142, uptime: 99.9, alerts: 2 },
  { name: '로비 A',        detections: 98,  uptime: 99.9, alerts: 0 },
  { name: '서측 주차장',   detections: 87,  uptime: 98.5, alerts: 5 },
  { name: '후문 출구',     detections: 76,  uptime: 99.9, alerts: 1 },
  { name: '정문 입구 02',  detections: 65,  uptime: 99.9, alerts: 0 },
  { name: '지하 주차장 A', detections: 54,  uptime: 97.2, alerts: 1 },
  { name: '1층 홀',         detections: 112, uptime: 99.9, alerts: 0 },
  { name: '2층 복도',      detections: 43,  uptime: 99.9, alerts: 0 },
]
