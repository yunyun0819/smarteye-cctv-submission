import { useState, useEffect, useRef } from 'react'
import {
  Camera, Users, Car, AlertTriangle, Brain,
  Activity, TrendingUp, TrendingDown, Maximize2,
  Shield, Zap, WifiOff, RefreshCw,
} from 'lucide-react'
import { cameraApi, analysisApi } from '../api'
import { eventApi } from '../api/eventApi'
import DetectionOverlay from '../components/DetectionOverlay'
import useMonitorStore from '../store/useMonitorStore'

const typeConfig = {
  person:  { label: '사람',     color: '#00d4ff', Icon: Users },
  vehicle: { label: '차량',     color: '#10b981', Icon: Car   },
  anomaly: { label: '이상행동', color: '#ef4444', Icon: AlertTriangle },
}

/** 이벤트 로그(EventLog.jsx)와 동일한 유형·심각도 표시 */
const EVENT_TYPE_CONFIG = {
  person:  { label: '사람', color: '#00d4ff', Icon: Users },
  vehicle: { label: '차량', color: '#10b981', Icon: Car },
  alert:   { label: '알림', color: '#ef4444', Icon: AlertTriangle },
  shield:  { label: '보안', color: '#f59e0b', Icon: Shield },
}
const SEVERITY_CONFIG = {
  normal:  { label: '정상', color: '#10b981', bg: 'rgba(16,185,129,0.1)',  border: 'rgba(16,185,129,0.25)' },
  caution: { label: '주의', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.25)' },
  warning: { label: '경고', color: '#f97316', bg: 'rgba(249,115,22,0.1)', border: 'rgba(249,115,22,0.25)' },
  danger:  { label: '위험', color: '#ef4444', bg: 'rgba(239,68,68,0.1)',  border: 'rgba(239,68,68,0.25)' },
  info:    { label: '정상', color: '#10b981', bg: 'rgba(16,185,129,0.1)',  border: 'rgba(16,185,129,0.25)' },
}

const FEED_PAGE_SIZE = 10
const FEED_POLL_MS = 5000

function ConfidenceBar({ value, color }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, height: 6, background: 'rgba(255,255,255,0.05)', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ width: `${value}%`, height: '100%', background: color, borderRadius: 3, boxShadow: `0 0 6px ${color}60` }} />
      </div>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color, minWidth: 42 }}>{value.toFixed(1)}%</span>
    </div>
  )
}

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

const STATUS_COLOR = { ONLINE: '#10b981', OFFLINE: '#ef4444', ERROR: '#f59e0b' }
const STATUS_LABEL = { ONLINE: '온라인', OFFLINE: '오프라인', ERROR: '오류' }

const gradients = [
  'linear-gradient(135deg, #0a1628 0%, #0d2040 50%, #091520 100%)',
  'linear-gradient(135deg, #0a1a14 0%, #0d2a20 50%, #091510 100%)',
  'linear-gradient(135deg, #1a1208 0%, #2a1e0d 50%, #150e05 100%)',
  'linear-gradient(135deg, #12080a 0%, #200d12 50%, #100609 100%)',
  'linear-gradient(135deg, #080a1a 0%, #0d1028 50%, #060812 100%)',
  'linear-gradient(135deg, #0a0a0a 0%, #141414 50%, #0a0a0a 100%)',
]


// 스트림 끊김 감지 시 자동 재시도 정책: 신호를 최대 3회 재확인 후에도 응답이 없으면 ERROR로 전환
const MAX_SIGNAL_CHECKS = 3
const SIGNAL_RETRY_DELAY_MS = 1500

function CameraFeed({ cam, index, refreshKey, liveBoxes, onRetry, onStreamFail }) {
  const [streamError, setStreamError] = useState(false)
  const [localRetry, setLocalRetry] = useState(0)
  const failCountRef = useRef(0)
  const feedRef = useRef(null)
  const streamUrl = cam.rtsp && cam.status === 'ONLINE'
    ? `${BASE_URL}/api/camera/preview/stream?rtsp=${encodeURIComponent(cam.rtsp)}&_t=${refreshKey}_${localRetry}`
    : null

  useEffect(() => {
    setStreamError(false)
    failCountRef.current = 0
  }, [refreshKey, cam.status])

  const handleStreamError = () => {
    failCountRef.current += 1
    if (failCountRef.current >= MAX_SIGNAL_CHECKS) {
      setStreamError(true)
      onStreamFail && onStreamFail(cam.id)
      return
    }
    // 신호 재확인: 잠시 후 스트림을 다시 연결 시도
    setTimeout(() => setLocalRetry(k => k + 1), SIGNAL_RETRY_DELAY_MS)
  }

  const handleStreamRetry = (e) => {
    e.stopPropagation()
    setStreamError(false)
    failCountRef.current = 0
    setLocalRetry(k => k + 1)
  }

  const handleErrorRetry = (e) => {
    e.stopPropagation()
    onRetry && onRetry(cam.id)
  }

  const handleFullscreen = (e) => {
    e.stopPropagation()
    if (feedRef.current) feedRef.current.requestFullscreen?.()
  }

  return (
    <div
      className="cam-card"
      style={{ animationDelay: `${index * 0.08}s` }}
    >
      <div ref={feedRef} className="cam-feed" style={{ background: gradients[index % gradients.length] }}>
        {streamUrl && !streamError && (
          <img
            src={streamUrl}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0 }}
            alt={cam.name}
            onError={handleStreamError}
          />
        )}
        <div className="scanline" />
        <div className="cam-grid" />
        {cam.status === 'OFFLINE' && (
          <div className="cam-offline-overlay">
            <WifiOff size={22} color="#f87171" />
            <span>신호 없음</span>
          </div>
        )}
        {cam.status === 'ERROR' && (
          <div className="cam-offline-overlay" style={{ color: '#f59e0b', gap: 10 }}>
            <AlertTriangle size={22} color="#f59e0b" />
            <span style={{ fontSize: 13, fontWeight: 600 }}>연결 오류</span>
            <span style={{ fontSize: 11, color: 'rgba(245,158,11,0.7)' }}>카메라 연결이 끊어졌습니다</span>
            <button
              onClick={handleErrorRetry}
              style={{
                marginTop: 4, padding: '5px 14px',
                background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.5)',
                borderRadius: 6, color: '#f59e0b', fontSize: 12, fontWeight: 600,
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
              }}
            >
              <RefreshCw size={12} /> 갱신
            </button>
          </div>
        )}
        {streamError && cam.status === 'ONLINE' && (
          <div className="cam-offline-overlay" style={{ color: '#94a3b8', gap: 10 }}>
            <WifiOff size={20} color="#94a3b8" />
            <span style={{ fontSize: 13, fontWeight: 600 }}>스트림 오류</span>
            <button
              onClick={handleStreamRetry}
              style={{
                marginTop: 4, padding: '5px 14px',
                background: 'rgba(148,163,184,0.1)', border: '1px solid rgba(148,163,184,0.3)',
                borderRadius: 6, color: '#94a3b8', fontSize: 12, fontWeight: 600,
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
              }}
            >
              <RefreshCw size={12} /> 갱신
            </button>
          </div>
        )}
        <div className="cam-top">
          <span className="cam-name">{cam.name}</span>
          {cam.status === 'ONLINE'
            ? <span className="live-badge"><span className="live-dot" /> LIVE</span>
            : <span className="live-badge" style={{ color: STATUS_COLOR[cam.status], background: `${STATUS_COLOR[cam.status]}15`, borderColor: `${STATUS_COLOR[cam.status]}30` }}>
                {STATUS_LABEL[cam.status]}
              </span>
          }
        </div>
        {/* 실시간 AI 검출 오버레이 (FastAPI detections 폴링) — 없으면 기존 데모 박스로 폴백 */}
        {cam.status === 'ONLINE' && <DetectionOverlay boxes={liveBoxes} />}
        {!liveBoxes?.length && cam.persons > 0 && cam.status === 'ONLINE' && (
          <div className="bbox bbox-person" style={{ top: '32%', left: '15%', width: '30%', height: '40%' }}>
            <div className="bbox-label" style={{ color: cam.color }}>
              <Users size={8} /> {cam.persons}명
            </div>
          </div>
        )}
        {!liveBoxes?.length && cam.plate && cam.status === 'ONLINE' && (
          <div className="bbox bbox-vehicle" style={{ bottom: '18%', right: '8%', width: '42%', height: '28%' }}>
            <div className="bbox-label" style={{ color: '#f59e0b' }}>
              <Car size={8} /> {cam.plate}
            </div>
          </div>
        )}
        {cam.alert && cam.status === 'ONLINE' && (
          <div className="cam-alert-overlay">
            <AlertTriangle size={12} /><span>ALERT</span>
          </div>
        )}
        <div className="cam-bar">
          <span className="cam-time">
            {cam.location || '—'} · {new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}
          </span>
          <div className="cam-controls">
            <button className="cam-btn" onClick={handleFullscreen} title="전체화면"><Maximize2 size={10} /></button>
          </div>
        </div>
      </div>
    </div>
  )
}

function KpiCard({ icon: Icon, value, label, color, trend }) {
  return (
    <div className="kpi-card">
      <div className="kpi-icon" style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
        <Icon size={18} color={color} />
      </div>
      <div className="kpi-body">
        <div className="kpi-value" style={{ color }}>{value}</div>
        <div className="kpi-label">{label}</div>
      </div>
      {trend !== undefined && (
        <div className="kpi-trend" style={{ color: trend > 0 ? '#10b981' : trend < 0 ? '#ef4444' : '#94a3b8' }}>
          {trend > 0 ? <TrendingUp size={12} /> : trend < 0 ? <TrendingDown size={12} /> : null}
          <span>{trend !== 0 ? `${Math.abs(trend)}%` : '—'}</span>
        </div>
      )}
    </div>
  )
}

const LAYOUTS = [
  { label: '2×3', cols: 3, count: 6  },
  { label: '3×3', cols: 3, count: 9  },
  { label: '4×4', cols: 4, count: 16 },
]

export default function Dashboard({ user }) {
  const [cameras, setCameras] = useState([])
  const [feedEvents, setFeedEvents] = useState([])
  const [detections, setDetections] = useState([])
  const [layoutIdx, setLayoutIdx] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  // AI 검출 오버레이 { [cameraId]: { boxes: [...], ts } }
  const [liveDetections, setLiveDetections] = useState({})

  const { monitorOrder } = useMonitorStore()

  // 개인/관리자는 전체(99), 기업 사원은 max_security_level 기준으로 접근 제한
  const maxLevel = user?.max_security_level ?? 99

  useEffect(() => {
    cameraApi.getAll().then(setCameras)
    analysisApi.getDetections().then(setDetections)
  }, [])

  // 이벤트 로그와 동일 API(GET /api/events) — 5초마다 최신 목록 갱신
  useEffect(() => {
    const loadFeedEvents = () => {
      eventApi.getList({}, 0, FEED_PAGE_SIZE)
        .then(data => setFeedEvents(data?.events ?? []))
        .catch(() => {})
    }
    loadFeedEvents()
    const timer = setInterval(loadFeedEvents, FEED_POLL_MS)
    return () => clearInterval(timer)
  }, [])

  // AI 검출 박스 폴링 (2초마다) — CCTV 타일 오버레이
  useEffect(() => {
    const poll = () => {
      cameraApi.getDetectionsLatest()
        .then(data => setLiveDetections(data || {}))
        .catch(() => {})
    }
    poll()
    const timer = setInterval(poll, 2000)
    return () => clearInterval(timer)
  }, [])

  // 10초마다 카메라 상태 자동 갱신 (재연결 감지)
  useEffect(() => {
    const timer = setInterval(() => {
      cameraApi.getAll().then(data => {
        setCameras(data)
        setRefreshKey(k => k + 1)
      }).catch(() => {})
    }, 10000)
    return () => clearInterval(timer)
  }, [])

  const handleRefresh = () => {
    if (refreshing) return
    setRefreshing(true)
    const errorCams = cameras.filter(c => c.status === 'ERROR')
    Promise.all(errorCams.map(c => cameraApi.setStatus(c.id, true).catch(() => {})))
      .then(() => cameraApi.getAll())
      .then(data => {
        setCameras(data)
        setRefreshKey(k => k + 1)
      }).finally(() => {
        setTimeout(() => setRefreshing(false), 600)
      })
  }

  const handleRetry = (camId) => {
    cameraApi.setStatus(camId, true)
      .then(() => cameraApi.getAll())
      .then(data => {
        setCameras(data)
        setRefreshKey(k => k + 1)
      })
      .catch(() => {})
  }

  // 신호 3회 재확인 후에도 응답 없을 때 호출됨 — 카메라 상태를 ERROR로 전환
  const handleStreamFail = (camId) => {
    cameraApi.markError(camId)
      .then(() => cameraApi.getAll())
      .then(data => setCameras(data))
      .catch(() => {})
  }

  // 보안 레벨 기준 접근 가능 카메라 필터링
  const accessibleCameras = cameras
    .filter(c => !c.security_level || c.security_level <= maxLevel)
    .sort((a, b) => a.name.localeCompare(b.name))

  const camMap = Object.fromEntries(accessibleCameras.map(c => [c.id, c]))

  // 모니터링 편성 순서가 있으면 그 순서 사용, 없으면 기본 정렬
  const orderedCameras = monitorOrder.length > 0
    ? monitorOrder.map(id => camMap[id]).filter(Boolean)
    : accessibleCameras

  const layout = LAYOUTS[layoutIdx]
  const displayCameras = orderedCameras.slice(0, layout.count)
  const rowCount = Math.max(Math.ceil(displayCameras.length / layout.cols), 1)
  const onlineCnt = accessibleCameras.filter(c => c.status === 'ONLINE').length
  const recentDetections = detections.slice(0, 3)

  return (
    <div className="content">
      <div className="kpi-row" style={{ gridTemplateColumns: 'minmax(220px, 320px)' }}>
        <KpiCard icon={Camera} value={`${onlineCnt} / ${accessibleCameras.length}`} label="활성 카메라" color="#00d4ff" trend={0} />
      </div>

      <div className="mid-row">
        <section className="cam-section">
          <div className="section-header">
            <div className="section-title">
              <Camera size={14} color="#00d4ff" />
              <span>실시간 CCTV 모니터링</span>
              <span className="section-badge">
                {displayCameras.length} / {accessibleCameras.length} 채널
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div className="grid-controls">
                {LAYOUTS.map((l, i) => (
                  <button
                    key={l.label}
                    className={`grid-btn ${layoutIdx === i ? 'active' : ''}`}
                    onClick={() => setLayoutIdx(i)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <button
                className="icon-btn"
                style={{ width: 32, height: 32, color: refreshing ? '#00d4ff' : 'var(--text-dim)' }}
                onClick={handleRefresh}
                title="카메라 연결 갱신"
                disabled={refreshing}
              >
                <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
              </button>
            </div>
          </div>
          <div className="cam-grid-layout" style={{ gridTemplateColumns: `repeat(${layout.cols}, 1fr)`, gridTemplateRows: `repeat(${rowCount}, 1fr)`, gridAutoRows: '1fr' }}>
            {displayCameras.map((cam, i) => <CameraFeed key={cam.id} cam={cam} index={i} refreshKey={refreshKey} liveBoxes={liveDetections[cam.id]?.boxes || null} onRetry={handleRetry} onStreamFail={handleStreamFail} />)}
          </div>
        </section>

        <aside className="feed-panel">
          <div className="section-header">
            <div className="section-title">
              <Activity size={14} color="#10b981" />
              <span>실시간 활동 피드</span>
            </div>
            <div className="live-indicator"><span className="live-dot sm" /> LIVE</div>
          </div>
          <div className="feed-list">
            {feedEvents.map((ev, i) => {
              const tc = EVENT_TYPE_CONFIG[ev.type] || EVENT_TYPE_CONFIG.alert
              const sc = SEVERITY_CONFIG[ev.severity] || SEVERITY_CONFIG.normal
              const color = ev.color || tc.color
              const TypeIcon = tc.Icon
              return (
                <div key={ev.id ?? i} className="feed-item" style={{ animationDelay: `${i * 0.05}s`, opacity: ev.status === '처리완료' ? 0.55 : 1 }}>
                  <div className="feed-icon" style={{ background: `${color}15`, border: `1px solid ${color}30` }}>
                    <TypeIcon size={12} color={color} />
                  </div>
                  <div className="feed-body">
                    <div className="feed-label">{ev.label}</div>
                    <div className="feed-meta">
                      <Camera size={9} color="#94a3b8" /><span>{ev.camera || '—'}</span>
                      <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 4, background: sc.bg, border: `1px solid ${sc.border}`, color: sc.color }}>
                        {sc.label}
                      </span>
                    </div>
                  </div>
                  <span className="feed-time">{ev.time}</span>
                </div>
              )
            })}
            {feedEvents.length === 0 && (
              <div style={{ padding: '24px 12px', textAlign: 'center', color: '#64748b', fontSize: 12 }}>
                이벤트가 없습니다.
              </div>
            )}
          </div>
        </aside>
      </div>

      <section className="cam-section" style={{ flexShrink: 0 }}>
        <div className="section-header">
          <div className="section-title">
            <Brain size={14} color="#8b5cf6" />
            <span>최근 AI 탐지 결과</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Zap size={11} color="#f59e0b" />
            <span style={{ fontSize: 10, color: '#94a3b8' }}>실시간</span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr 180px 70px', gap: 8, padding: '4px 10px', fontSize: 10, color: '#94a3b8', letterSpacing: 0.8, textTransform: 'uppercase', borderBottom: '1px solid rgba(0,212,255,0.1)' }}>
            <span>유형</span><span>카메라</span><span>감지 내용</span><span>신뢰도</span><span>시간</span>
          </div>
          {recentDetections.map((d, i) => {
            const cfg = typeConfig[d.type]
            return (
              <div key={d.id} className="ai-detection-row" style={{ animationDelay: `${i * 0.05}s` }}>
                <span className={`det-badge det-${d.type}`}>
                  <cfg.Icon size={10} /> {cfg.label}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  <Camera size={10} color="#94a3b8" />
                  <span style={{ color: '#cbd5e1' }}>{d.camera}</span>
                </div>
                <span style={{ fontSize: 12, color: '#e2e8f0' }}>{d.detail}</span>
                <ConfidenceBar value={d.confidence} color={cfg.color} />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#94a3b8', textAlign: 'right' }}>{d.time}</span>
              </div>
            )
          })}
          {recentDetections.length === 0 && (
            <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: 12 }}>탐지 결과가 없습니다.</div>
          )}
        </div>
      </section>
    </div>
  )
}
