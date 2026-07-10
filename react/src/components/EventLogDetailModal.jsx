/**
 * [김도희] 이벤트 상세 모달
 *
 * DB 매핑:
 * - event_log              : el_event_title, el_event_message, el_location_name, el_status, el_image_url, el_video_url
 * - event_ai_classification: eac_ai_model_name, eac_predicted_type, eac_risk_score, eac_ai_reason
 *
 * 기능: 차량정보, AI분류결과, 이미지/영상 미리보기, 처리완료, AI재분류(SGDRegressor/SGDRegressor-PA)
 */
import { useState } from 'react'
import { X, Image, Film } from 'lucide-react'

// 심각도 4단계 + 한글/API 코드 매핑 (구버전 info/정보 → 정상)
const SEVERITY_STYLE = {
  normal:  { label: '정상', color: '#10b981' },
  caution: { label: '주의', color: '#f59e0b' },
  warning: { label: '경고', color: '#f97316' },
  danger:  { label: '위험', color: '#ef4444' },
  info:    { label: '정상', color: '#10b981' }, // 구버전 info 호환
  '정상':  { label: '정상', color: '#10b981' },
  '주의':  { label: '주의', color: '#f59e0b' },
  '경고':  { label: '경고', color: '#f97316' },
  '위험':  { label: '위험', color: '#ef4444' },
  '정보':  { label: '정상', color: '#10b981' },
}

const overlay = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
}

const modal = {
  background: '#f8fafc', color: '#0f172a', borderRadius: 16, width: '100%',
  maxWidth: 560, maxHeight: 'calc(100vh - 48px)', overflowY: 'auto',
  boxShadow: '0 24px 48px rgba(0,0,0,0.35)',
}

const section = {
  background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10,
  padding: '12px 14px', marginBottom: 10,
}

/** el_detected_at 포맷 */
function formatDateTime(value) {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** el_image_url / el_video_url 유효성 (# placeholder 제외) */
function isValidMediaUrl(url) {
  if (!url || typeof url !== 'string') return false
  const trimmed = url.trim()
  return trimmed !== '#' && trimmed !== '' && !trimmed.startsWith('#')
}

const mediaBtnStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '7px 12px',
  fontSize: 12,
  fontWeight: 500,
  color: '#475569',
  background: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: 8,
  textDecoration: 'none',
  cursor: 'pointer',
}

/** 감지 이미지·녹화 영상 링크 버튼 */
function MediaLink({ url, label, icon: Icon }) {
  if (!isValidMediaUrl(url)) return null
  const external = url.startsWith('http://') || url.startsWith('https://')
  const props = external
    ? { href: url, target: '_blank', rel: 'noreferrer' }
    : { href: url, download: true }

  return (
    <a {...props} style={mediaBtnStyle}>
      {Icon && <Icon size={14} strokeWidth={2} />}
      {label}
    </a>
  )
}

function Row({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13, marginBottom: 6 }}>
      <span style={{ color: '#64748b' }}>{label}</span>
      <span style={{ color: '#0f172a', textAlign: 'right' }}>{value ?? '-'}</span>
    </div>
  )
}

export default function EventLogDetailModal({ detail, loading, onClose, onComplete, onReclassify, reclassifyLoading, completeLoading }) {
  const [selectedModel, setSelectedModel] = useState('SGDRegressor')

  if (!detail && !loading) return null

  const sev = detail ? (SEVERITY_STYLE[detail.severityLabel] || SEVERITY_STYLE[detail.severity] || SEVERITY_STYLE.normal) : SEVERITY_STYLE.normal
  const isVehicle = detail?.eventTypeCode === 'vehicle'
  const isProcessed = detail?.status === '처리완료'

  return (
    <div style={overlay} onClick={onClose}>
      <div style={modal} onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 18px', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>이벤트 상세</h3>
            {isProcessed && (
              <span style={{
                fontSize: 11, fontWeight: 600, color: '#059669',
                background: '#ecfdf5', border: '1px solid #a7f3d0',
                padding: '3px 8px', borderRadius: 6,
              }}>
                처리완료
              </span>
            )}
          </div>
          <button type="button" onClick={onClose} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '16px 18px' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>불러오는 중...</div>
          ) : (
            <>
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 17, fontWeight: 700, color: sev.color, marginBottom: 6 }}>
                  [{sev.label}] {detail.eventTitle}
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {formatDateTime(detail.detectedAt)} · {detail.locationName} · {detail.sourceName}
                </div>
              </div>

              <div style={section}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8 }}>이벤트 유형</div>
                <Row label="유형 코드" value={detail.eventTypeCode} />
                <Row label="유형명" value={detail.eventTypeName} />
                <Row label="설명" value={detail.eventTypeDescription} />
                <Row label="사용 여부" value={detail.eventTypeUseYn === 'Y' ? '사용' : detail.eventTypeUseYn === 'N' ? '미사용' : detail.eventTypeUseYn} />
                <Row label="유형 등록일" value={formatDateTime(detail.eventTypeCreatedAt)} />
              </div>

              <div style={section}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8 }}>이벤트 내용</div>
                <div style={{ fontSize: 13, lineHeight: 1.6 }}>{detail.eventMessage}</div>
                <div style={{ marginTop: 8, fontSize: 12, color: '#94a3b8' }}>
                  감지 시각 {formatDateTime(detail.detectedAt)} · 등록 시각 {formatDateTime(detail.createdAt)}
                </div>
              </div>

              {isVehicle && (
                <div style={section}>
                  {/* etc_event_type_id = vehicle → el_plate_number 등 */}
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8 }}>차량 정보</div>
                  <Row label="차량번호" value={detail.plateNumber} />
                  <Row label="차종" value={detail.vehicleType} />
                  <Row label="차량색상" value={detail.vehicleColor} />
                  <Row label="블랙리스트" value={detail.isBlacklist === 'Y' ? 'Y' : 'N'} />
                </div>
              )}

              {(detail.isDuplicate === 'Y' || detail.duplicateGroupId || (detail.duplicateCount != null && detail.duplicateCount > 1)) && (
                <div style={section}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8 }}>중복 그룹 (NMS)</div>
                  <Row label="중복 여부" value={detail.isDuplicate === 'Y' ? '중복' : '원본'} />
                  <Row label="그룹 ID" value={detail.duplicateGroupId} />
                  <Row label="대표 이벤트 ID" value={detail.mainEventId} />
                  <Row label="중복 건수" value={detail.duplicateCount != null ? `${detail.duplicateCount}건` : '-'} />
                  <Row label="그룹 유형" value={detail.duplicateGroupEventTypeCode} />
                  <Row label="그룹 위치" value={detail.duplicateGroupLocationName} />
                  <Row label="최초 감지" value={formatDateTime(detail.duplicateFirstDetectedAt)} />
                  <Row label="최근 감지" value={formatDateTime(detail.duplicateLastDetectedAt)} />
                  <Row label="그룹 생성일" value={formatDateTime(detail.duplicateGroupCreatedAt)} />
                </div>
              )}

              <div style={section}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8 }}>AI 분류 결과</div>
                <Row label="사용 모델" value={detail.aiModelName} />
                <Row label="분류 시각" value={formatDateTime(detail.classifiedAt)} />
                <Row label="예측 유형" value={detail.predictedType} />
                <Row label="예측 심각도" value={detail.predictedSeverity} />
                <Row label="신뢰도" value={detail.confidenceScore != null ? `${detail.confidenceScore}%` : '-'} />
                <Row label="위험 점수" value={detail.riskScore != null ? `${detail.riskScore}점` : '-'} />
                <Row label="판단 근거" value={detail.aiReason} />
                {/* POST /api/events/:id/classify — SGDRegressor / SGDRegressor-PA */}
                {onReclassify && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
                    <select
                      value={selectedModel}
                      onChange={e => setSelectedModel(e.target.value)}
                      style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
                    >
                      <option value="SGDRegressor">SGDRegressor</option>
                      <option value="SGDRegressor-PA">SGDRegressor-PA</option>
                    </select>
                    <button
                      onClick={() => onReclassify(selectedModel)}
                      disabled={reclassifyLoading}
                      style={{
                        padding: '6px 12px', borderRadius: 6, border: 'none',
                        background: reclassifyLoading ? '#94a3b8' : '#2563eb', color: '#fff',
                        fontSize: 12, cursor: reclassifyLoading ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {reclassifyLoading ? '분류 중...' : 'AI 재분류'}
                    </button>
                  </div>
                )}
              </div>

              <div style={section}>
                {/* el_image_url, el_video_url */}
                <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8 }}>이미지 / 영상</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <MediaLink url={detail.imageUrl} label="감지 이미지" icon={Image} />
                  <MediaLink url={detail.videoUrl} label="녹화 영상" icon={Film} />
                  {!isValidMediaUrl(detail.imageUrl) && !isValidMediaUrl(detail.videoUrl) && (
                    <span style={{ fontSize: 12, color: '#94a3b8' }}>등록된 이미지·영상이 없습니다.</span>
                  )}
                </div>
                {/* base64 data URL(FastAPI 검출 스냅샷) 및 http URL 모두 미리보기 지원 */}
                {isValidMediaUrl(detail.imageUrl) && (detail.imageUrl.startsWith('http') || detail.imageUrl.startsWith('data:image')) && (
                  <img
                    src={detail.imageUrl}
                    alt="감지 이미지"
                    style={{ marginTop: 10, width: '100%', borderRadius: 8, border: '1px solid #e2e8f0' }}
                  />
                )}
                {isValidMediaUrl(detail.videoUrl) && detail.videoUrl.startsWith('http') && (
                  <video
                    src={detail.videoUrl}
                    controls
                    style={{ marginTop: 10, width: '100%', borderRadius: 8, border: '1px solid #e2e8f0' }}
                  />
                )}
              </div>

              <div style={{
                fontSize: 13, marginBottom: 14, padding: '10px 12px', borderRadius: 8,
                background: isProcessed ? '#ecfdf5' : '#f8fafc',
                border: `1px solid ${isProcessed ? '#a7f3d0' : '#e2e8f0'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <span style={{ color: '#64748b' }}>처리 상태</span>
                <strong style={{ color: isProcessed ? '#059669' : '#475569' }}>
                  {detail.status || '미처리'}
                </strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" onClick={onClose}
                  style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                  닫기
                </button>
                <button type="button" onClick={onComplete} disabled={isProcessed || completeLoading}
                  style={{
                    padding: '8px 16px', borderRadius: 8, border: 'none',
                    background: isProcessed || completeLoading ? '#94a3b8' : '#0f172a', color: '#fff',
                    cursor: isProcessed || completeLoading ? 'not-allowed' : 'pointer',
                  }}>
                  {completeLoading ? '처리 중...' : isProcessed ? '처리 완료됨' : '처리 완료'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
