import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  X, Clock, Camera, MapPin, Tag, Gauge, ImageOff, Repeat, Video, Sparkles,
  Siren, CheckCircle2, Loader,
} from 'lucide-react'
import { emergencyApi } from '../api'

// 알림 타입 → 감지 유형 한글 라벨 (백엔드 NotificationDto.type 기준)
const TYPE_LABEL = {
  intrusion:         '무단 침입',
  vehicle:           '차량 감지',
  fire:              '화재',
  system:            '시스템',
  abnormal:          '이상행동',
  person:            '사람 감지',
  fall:              '낙상',
  seizure:           '발작(경련)',
  prolonged_fall:    '장시간 낙상',
  unconscious:       '의식불명 의심',
  blacklist_person:  '블랙리스트 인물',
  blacklist_vehicle: '블랙리스트 차량',
  severity_alert:    '이벤트 심각도 알림',
  qna:               '1:1 문의',
}

// 응급 사건 추적 대상 알림 타입 (백엔드 emergency_cases와 연동)
const EMERGENCY_TYPES = ['fall', 'seizure', 'prolonged_fall', 'unconscious']

// 위치 이력의 원본 이벤트 타입 → 한글 라벨 (마이페이지 응급 사건 이력 카드에서도 재사용)
export const EVENT_TYPE_LABEL = {
  FALL_DETECTED:         '낙상',
  SEIZURE_DETECTED:      '발작(경련)',
  PROLONGED_FALL:        '장시간 낙상',
  UNCONSCIOUS_SUSPECTED: '의식불명 의심',
}

const rowStyle = { display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 12 }
const labelStyle = { display: 'flex', alignItems: 'center', gap: 5, width: 92, flexShrink: 0, color: '#64748b' }
const valueStyle = { color: '#e2e8f0', flex: 1, wordBreak: 'break-word' }

// "2026-07-03T14:25:31" → "14:25:31" (같은 날짜면 시각만, 아니면 날짜까지)
function formatDetectedAt(isoStr) {
  if (!isoStr) return '-'
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return '-'
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString('ko-KR', { hour12: false })
  return sameDay ? time : `${d.toLocaleDateString('ko-KR')} ${time}`
}

/**
 * NotificationDetailModal — 알림 카드 클릭 시 "왜 이 알람이 왔는지" 근거를 보여주는 상세 모달
 * @param {object}   notif            - 클릭한 알림 (NotificationModal의 notifications 원소)
 * @param {function} onClose          - 모달 닫기
 * @param {function} onNavigateCamera - "실시간 모니터링 보기" 클릭 시 호출 (cameraId 전달)
 */
export default function NotificationDetailModal({ notif, onClose, onNavigateCamera }) {
  // 응급 알림(낙상/발작 등)일 때만 채워지는 사건·동선 정보
  const [emergencyCase, setEmergencyCase] = useState(null)
  const [caseHistory, setCaseHistory] = useState([])
  const [resolving, setResolving] = useState(false)

  const notifId = notif?.id
  const isEmergency = !!notif && EMERGENCY_TYPES.includes(notif.type)

  useEffect(() => {
    setEmergencyCase(null)
    setCaseHistory([])
    if (!notifId || !isEmergency) return

    let cancelled = false
    emergencyApi.getCaseForNotification(notifId)
      .then(c => {
        if (cancelled || !c) return
        setEmergencyCase(c)
        return emergencyApi.getHistory(c.caseId).then(h => { if (!cancelled) setCaseHistory(h) })
      })
      .catch(() => {}) // 사건 정보가 없어도 알림 상세는 그대로 보여줌
    return () => { cancelled = true }
  }, [notifId, isEmergency])

  const handleResolve = async () => {
    if (!emergencyCase || resolving) return
    setResolving(true)
    try {
      const res = await emergencyApi.resolve(emergencyCase.caseId)
      if (res?.success) {
        setEmergencyCase(prev => prev ? { ...prev, status: 'RESOLVED', resolvedAt: new Date().toISOString() } : prev)
      }
    } catch (err) {
      console.error('사건 종료 처리 실패:', err)
    } finally {
      setResolving(false)
    }
  }

  if (!notif) return null

  const confidencePct = typeof notif.confidence === 'number'
    ? `${Math.round(notif.confidence * 100)}%`
    : null

  return createPortal(
    <>
      {/* 배경 오버레이 */}
      <div
        className="notif-detail-guard"
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)', zIndex: 10000 }}
      />

      {/* 모달 — 화면 정중앙 */}
      <div className="notif-detail-guard" style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 420, maxHeight: 'calc(100vh - 60px)', overflowY: 'auto',
        background: '#0f1923',
        border: '1px solid #1e2d3d', borderRadius: 16,
        zIndex: 10001, padding: 24,
        display: 'flex', flexDirection: 'column', gap: 16,
      }}>
        {/* 헤더 */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#e2e8f0' }}>{notif.title}</div>
            {notif.duplicateCount > 1 && (
              // 중복 판단 시간 윈도우는 서버 설정(notification.dedup.window-seconds)값이라
              // 프론트에 고정 초 단위로 노출하지 않는다 - 설정을 바꾸면 문구가 실제 값과 어긋나므로
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#f59e0b', marginTop: 4 }}>
                <Repeat size={11} /> 짧은 간격 내 {notif.duplicateCount}회 반복 감지
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569', padding: 4, lineHeight: 0, flexShrink: 0 }}
          >
            <X size={16} />
          </button>
        </div>

        {/* 스냅샷 */}
        <div style={{
          width: '100%', aspectRatio: '16 / 9', borderRadius: 10, overflow: 'hidden',
          background: 'rgba(255,255,255,0.04)', border: '1px solid #1e2d3d',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          {notif.thumbnail ? (
            <img src={notif.thumbnail} alt="감지 스냅샷" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, color: '#334155' }}>
              <ImageOff size={22} />
              <span style={{ fontSize: 11 }}>스냅샷 없음</span>
            </div>
          )}
        </div>

        {/* 상세 정보 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '2px 0' }}>
          <div style={rowStyle}>
            <span style={labelStyle}><Clock size={12} /> AI 감지 시간</span>
            <span style={valueStyle}>{formatDetectedAt(notif.createdAt)}</span>
          </div>
          <div style={rowStyle}>
            <span style={labelStyle}><Camera size={12} /> 카메라</span>
            <span style={valueStyle}>{notif.cameraName || '-'}</span>
          </div>
          <div style={rowStyle}>
            <span style={labelStyle}><MapPin size={12} /> 위치</span>
            <span style={valueStyle}>{notif.locationName || '-'}</span>
          </div>
          <div style={rowStyle}>
            <span style={labelStyle}><Tag size={12} /> 감지 유형</span>
            <span style={valueStyle}>{TYPE_LABEL[notif.type] ?? notif.type ?? '-'}</span>
          </div>
          {confidencePct && (
            <div style={rowStyle}>
              <span style={labelStyle}><Gauge size={12} /> AI 신뢰도</span>
              <span style={valueStyle}>{confidencePct}</span>
            </div>
          )}
          {notif.aiSummary && (
            <div style={rowStyle}>
              <span style={labelStyle}><Sparkles size={12} /> AI 분석</span>
              <span style={valueStyle}>{notif.aiSummary}</span>
            </div>
          )}
        </div>

        {/* 응급 사건 추적 (낙상/발작 등 응급 알림 전용) */}
        {isEmergency && emergencyCase && (
          <div style={{
            border: `1px solid ${emergencyCase.status === 'ACTIVE' ? 'rgba(239,68,68,0.3)' : 'rgba(16,185,129,0.25)'}`,
            background: emergencyCase.status === 'ACTIVE' ? 'rgba(239,68,68,0.05)' : 'rgba(16,185,129,0.04)',
            borderRadius: 10, padding: '12px 14px',
            display: 'flex', flexDirection: 'column', gap: 10,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Siren size={13} color={emergencyCase.status === 'ACTIVE' ? '#ef4444' : '#10b981'} />
                <span style={{ fontSize: 12, fontWeight: 600, color: '#e2e8f0' }}>응급 사건 #{emergencyCase.caseId}</span>
                <span style={{
                  fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
                  background: emergencyCase.status === 'ACTIVE' ? 'rgba(239,68,68,0.14)' : 'rgba(16,185,129,0.14)',
                  color: emergencyCase.status === 'ACTIVE' ? '#ef4444' : '#10b981',
                }}>
                  {emergencyCase.status === 'ACTIVE' ? '진행 중' : '종료됨'}
                </span>
              </div>
              {emergencyCase.status === 'ACTIVE' && (
                <button
                  onClick={handleResolve}
                  disabled={resolving}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 5,
                    background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.4)',
                    borderRadius: 8, padding: '5px 12px', fontSize: 11, color: '#10b981',
                    cursor: resolving ? 'not-allowed' : 'pointer', opacity: resolving ? 0.6 : 1,
                  }}
                >
                  {resolving ? <Loader size={11} className="spin" /> : <CheckCircle2 size={11} />}
                  사건 종료
                </button>
              )}
            </div>

            {/* 동선(위치 이력) 타임라인 */}
            {caseHistory.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 10.5, color: '#64748b' }}>감지 동선 ({caseHistory.length}건)</div>
                <div style={{ maxHeight: 140, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {caseHistory.map(h => (
                    <div key={h.historyId} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                      <span style={{ color: '#64748b', fontFamily: 'Share Tech Mono', flexShrink: 0 }}>
                        {formatDetectedAt(h.detectedAt)}
                      </span>
                      <span style={{ color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {h.cameraName || `카메라 ${h.cameraId}`}{h.locationName ? ` · ${h.locationName}` : ''}
                      </span>
                      <span style={{ color: '#f59e0b', flexShrink: 0 }}>
                        {EVENT_TYPE_LABEL[h.eventType] ?? h.eventType}
                      </span>
                      {typeof h.confidence === 'number' && (
                        <span style={{ color: '#475569', flexShrink: 0 }}>{Math.round(h.confidence * 100)}%</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 원본 메시지 */}
        <div style={{
          fontSize: 12, color: '#94a3b8', lineHeight: 1.5,
          background: 'rgba(255,255,255,0.03)', border: '1px solid #1e2d3d',
          borderRadius: 8, padding: '10px 12px',
        }}>
          {notif.message}
        </div>

        {/* 액션 버튼 */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button
            onClick={onClose}
            style={{
              background: 'none', border: '1px solid #1e2d3d', borderRadius: 8,
              padding: '7px 14px', fontSize: 12, color: '#94a3b8', cursor: 'pointer',
            }}
          >
            닫기
          </button>
          <button
            onClick={() => { onNavigateCamera?.(notif.cameraId); onClose() }}
            disabled={!notif.cameraId}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: 'rgba(0,212,255,0.12)', border: '1px solid rgba(0,212,255,0.4)',
              borderRadius: 8, padding: '7px 16px', cursor: notif.cameraId ? 'pointer' : 'not-allowed',
              fontSize: 12, color: '#00d4ff', opacity: notif.cameraId ? 1 : 0.5,
            }}
          >
            <Video size={13} /> 실시간 모니터링 보기
          </button>
        </div>
      </div>
    </>,
    document.body
  )
}
