/**
 * [김도희] 이벤트 로그 프론트 API
 *
 * 담당 기능:
 * - GET  목록/통계/상세 (필터 + 페이지네이션)
 * - PATCH 처리완료
 * - GET  CSV 내보내기
 * - POST AI 재분류 (SGDRegressor / SGDRegressor-PA)
 *
 * VITE_USE_MOCK=true  → 로그인 등은 mock, 이벤트 로그 API는 아래 항목 모두 실제 백엔드 사용
 * VITE_USE_MOCK=false → 전체 real
 */
import { api } from './Http'

const PAGE_SIZE = 8

/** Spring 응답 { data: ... } 래핑 해제 */
const unwrap = (res) => res.data?.data ?? res.data

/** GET /api/events 쿼리 파라미터 (type, severity, cameraId, page, size) */
const buildParams = ({ type, severity, cameraId, page = 0, size = PAGE_SIZE } = {}) => {
  const params = { page, size }
  if (type && type !== 'all') params.type = type
  if (severity && severity !== 'all') params.severity = severity
  if (cameraId && cameraId !== 'all') params.cameraId = cameraId
  return params
}

export const eventApi = {
  /** GET /api/events — 필터 + 페이지네이션 목록 (mock 모드에서도 실제 DB) */
  getList: (filter = {}, page = 0, size = PAGE_SIZE) =>
    api.get('/api/events', { params: buildParams({ ...filter, page, size }) }).then(unwrap),

  /** Dashboard 등 기존 페이지 호환용 전체 목록 */
  getAll: () => eventApi.getList({}, 0, 100).then(page => page.events ?? []),

  /** GET /api/events/stats — 심각도별 KPI 집계 */
  getStats: (filter = {}) =>
    api.get('/api/events/stats', { params: buildParams(filter) }).then(unwrap),

  /** GET /api/events/:id — 상세 모달 */
  getDetail: (eventId) =>
    api.get(`/api/events/${eventId}`).then(unwrap),

  /** PATCH /api/events/:id/status — el_status → 처리완료 */
  updateStatus: (eventId, status = '처리완료') =>
    api.patch(`/api/events/${eventId}/status`, null, { params: { status } }).then(unwrap),

  /** GET /api/events/export — CSV Blob */
  exportCsv: (filter = {}) =>
    api.get('/api/events/export', {
      params: buildParams(filter),
      responseType: 'blob',
    }).then(res => res.data),

  /** GET /api/events/export/history — CSV보내기 이력 */
  getExportHistory: () =>
    api.get('/api/events/export/history').then(unwrap),

  /** POST /api/events/:id/classify — SGDRegressor / SGDRegressor-PA AI 재분류
   *  mock 모드에서도 항상 실제 백엔드 호출 (FastAPI 온라인 학습 검증용).
   *  로그인은 mock 토큰(se-dev-mock)으로 Spring 인증 통과. */
  classifyEvent: (eventId, model = 'SGDRegressor') =>
    api.post(`/api/events/${eventId}/classify`, null, { params: { model } }).then(unwrap),

  /** POST /api/events/migrate-severity — 구버전 3단계 심각도 DB 일괄 정규화 (1회 실행) */
  migrateSeverity: () =>
    api.post('/api/events/migrate-severity').then(unwrap),
}
