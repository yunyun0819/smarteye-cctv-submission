// camera_ai 테이블 매핑 기준 — 배열 순서가 곧 ca_type(0~3) 값
// (0:주차장/진입로, 1:건물 출입구, 2:실내매장, 3:야외/경계)
export const CAMERA_TYPES = [
  {
    id: 'parking',
    label: '주차장 / 진입로',
    icon: '🚗',
    options: [
      { id: 'lpr',             label: '번호판 인식 (LPR)' },
      { id: 'entry_log',       label: '입출차 자동기록' },
      { id: 'regular_vehicle', label: '정기차량 관리' },
      { id: 'blacklist',       label: '블랙리스트 차량 감지' },
      { id: 'illegal_parking', label: '불법주차 감지' },
    ],
  },
  {
    id: 'entrance',
    label: '건물 출입구',
    icon: '🚪',
    options: [
      { id: 'count',        label: '출입자 카운팅' },
      { id: 'face',         label: '안면 인식' },
      { id: 'mask',         label: '마스크 착용 감지' },
      { id: 'intrusion_in', label: '무단 침입 감지' },
    ],
  },
  {
    id: 'indoor',
    label: '실내 매장',
    icon: '🏪',
    options: [
      { id: 'customer_count', label: '고객 카운팅' },
      { id: 'crowd',          label: '혼잡도 분석' },
      { id: 'abnormal',       label: '응급상황' },
      { id: 'fire',           label: '화재/연기 감지' },
    ],
  },
  {
    id: 'outdoor',
    label: '야외 / 경계',
    icon: '🌿',
    options: [
      { id: 'intrusion', label: '침입 감지' },
      { id: 'loitering', label: '배회 감지' },
      { id: 'night',     label: '야간 강화 모드' },
      { id: 'fall',      label: '낙상 감지' },
    ],
  },
]

export const DEFAULT_SENSITIVITY = 70 // ca_sensitivity 기본값(DB DEFAULT)

// 체크박스 선택 상태(aiOptions: {[optionId]: boolean}) → camera_ai row 배열로 변환
// { ca_type, ca_number, is_active, ca_sensitivity, ca_config }
// zoneConfigs: {[optionId]: object} — entry_log/illegal_parking처럼 부가 설정(가상선/폴리곤 등)이
// 필요한 옵션의 설정 객체. 있으면 JSON 문자열로 직렬화해 ca_config 컬럼에 그대로 저장한다.
export function buildCameraAi(typeId, aiOptions, zoneConfigs = {}) {
  const caType = CAMERA_TYPES.findIndex(t => t.id === typeId)
  const typeObj = CAMERA_TYPES[caType]
  if (caType === -1 || !typeObj) return []
  return typeObj.options.map((opt, caNumber) => ({
    ca_type: caType,
    ca_number: caNumber,
    is_active: !!aiOptions[opt.id],
    ca_sensitivity: DEFAULT_SENSITIVITY,
    ca_config: zoneConfigs[opt.id] ? JSON.stringify(zoneConfigs[opt.id]) : null,
  }))
}

// camera_ai row 배열 → 체크박스 선택 상태(aiOptions)로 복원
export function restoreAiOptions(typeId, cameraAi) {
  const typeObj = CAMERA_TYPES.find(t => t.id === typeId)
  if (!typeObj || !Array.isArray(cameraAi)) return {}
  return Object.fromEntries(
    typeObj.options.map((opt, caNumber) => {
      const row = cameraAi.find(r => r.ca_number === caNumber && r.ca_type === CAMERA_TYPES.findIndex(t => t.id === typeId))
      return [opt.id, !!row?.is_active]
    })
  )
}

// camera_ai row 배열 → 옵션별 ca_config 파싱 결과({[optionId]: object}) 로 복원 (수정 화면 재진입용)
export function restoreZoneConfigs(typeId, cameraAi) {
  const typeObj = CAMERA_TYPES.find(t => t.id === typeId)
  if (!typeObj || !Array.isArray(cameraAi)) return {}
  const result = {}
  typeObj.options.forEach((opt, caNumber) => {
    const row = cameraAi.find(r => r.ca_number === caNumber && r.ca_type === CAMERA_TYPES.findIndex(t => t.id === typeId))
    if (row?.ca_config) {
      try { result[opt.id] = JSON.parse(row.ca_config) } catch { /* 파싱 실패 시 무시 */ }
    }
  })
  return result
}

// 선택된 옵션 라벨을 합친 표시용 문자열(aiModel) — 테이블 배지 등에 사용
export function buildAiModelLabel(typeId, aiOptions) {
  const typeObj = CAMERA_TYPES.find(t => t.id === typeId)
  if (!typeObj) return '—'
  const labels = typeObj.options.filter(o => aiOptions[o.id]).map(o => o.label)
  return labels.length > 0 ? labels.join(' · ') : typeObj.label
}
