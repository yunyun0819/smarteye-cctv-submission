import { useState, useEffect, useRef } from 'react'
import {
  Camera, Users, Car, AlertTriangle,
  Maximize2, WifiOff, RefreshCw, Plus, GripVertical, Minus, Trash2,
} from 'lucide-react'
import { cameraApi } from '../api'
import CameraRegisterModal from '../components/CameraRegisterModal'
import DetectionOverlay from '../components/DetectionOverlay'
import useMonitorStore from '../store/useMonitorStore'

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

const gradients = [
  'linear-gradient(135deg, #0a1628 0%, #0d2040 50%, #091520 100%)',
  'linear-gradient(135deg, #0a1a14 0%, #0d2a20 50%, #091510 100%)',
  'linear-gradient(135deg, #1a1208 0%, #2a1e0d 50%, #150e05 100%)',
  'linear-gradient(135deg, #12080a 0%, #200d12 50%, #100609 100%)',
  'linear-gradient(135deg, #080a1a 0%, #0d1028 50%, #060812 100%)',
  'linear-gradient(135deg, #0a0a0a 0%, #141414 50%, #0a0a0a 100%)',
  'linear-gradient(135deg, #0d1a20 0%, #0f2a30 50%, #081518 100%)',
  'linear-gradient(135deg, #1a0d20 0%, #2a1030 50%, #150820 100%)',
  'linear-gradient(135deg, #0a1510 0%, #0d2218 50%, #091208 100%)',
]

const GRID_LAYOUTS = [
  { label: '1열', cols: 1, count: 1  },
  { label: '2열', cols: 2, count: 4  },
  { label: '3열', cols: 3, count: 9  },
  { label: '4열', cols: 4, count: 16 },
]

const STATUS_COLOR = { ONLINE: '#10b981', OFFLINE: '#ef4444', ERROR: '#f59e0b' }
const STATUS_LABEL = { ONLINE: '온라인', OFFLINE: '오프라인', ERROR: '오류' }

// 스트림 끊김 감지 시 자동 재시도 정책: 신호를 최대 3회 재확인 후에도 응답이 없으면 ERROR로 전환
const MAX_SIGNAL_CHECKS = 3
const SIGNAL_RETRY_DELAY_MS = 1500

function CameraFeed({ cam, index, selected, onClick, refreshKey, lprPlate, detections, onRetry, onStreamFail }) {
  const [streamError, setStreamError] = useState(false)
  const [localRetry, setLocalRetry] = useState(0)
  const failCountRef = useRef(0)
  const feedRef = useRef(null)
  const now = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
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
      className={`mon-cam-card ${selected ? 'selected' : ''}`}
      style={{ animationDelay: `${index * 0.06}s` }}
      onClick={onClick}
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
        {cam.status === 'ONLINE' && <DetectionOverlay boxes={detections} />}
        {!detections?.length && cam.persons > 0 && cam.status === 'ONLINE' && (
          <div className="bbox bbox-person" style={{ top: '32%', left: '15%', width: '28%', height: '35%' }}>
            <div className="bbox-label" style={{ color: '#00d4ff' }}>
              <Users size={10} /> {cam.persons}명
            </div>
          </div>
        )}
        {!detections?.length && lprPlate && cam.status === 'ONLINE' && (
          <div className="bbox bbox-vehicle" style={{ bottom: '20%', right: '8%', width: '38%', height: '25%' }}>
            <div className="bbox-label" style={{ color: '#f59e0b' }}>
              <Car size={10} /> {lprPlate.plate}
            </div>
          </div>
        )}
        {cam.alert && (
          <div className="cam-alert-overlay">
            <AlertTriangle size={14} /><span>ALERT</span>
          </div>
        )}
        <div className="cam-bar">
          <span className="cam-time">{cam.location || cam.ip} · {now}</span>
          <div className="cam-controls">
            <button className="cam-btn" onClick={handleFullscreen} title="전체화면"><Maximize2 size={12} /></button>
          </div>
        </div>
        {selected && <div className="cam-selected-ring" />}
      </div>
    </div>
  )
}

export default function Monitoring({ user, focusCameraId, onFocusCameraHandled }) {
  const [cameras, setCameras] = useState([])
  const [selectedLayout, setSelectedLayout] = useState(2)
  const [selectedCam, setSelectedCam] = useState(null)
  const [listFilter, setListFilter] = useState('all')
  const [showRegisterModal, setShowRegisterModal] = useState(false)
  const [dragId, setDragId] = useState(null)
  const [dragOverId, setDragOverId] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  // 번호판 인식 최신 결과 { [cameraId]: { plate, confidence } }
  const [lprPlates, setLprPlates] = useState({})
  // AI 검출 오버레이 { [cameraId]: { boxes: [...], ts } }
  const [detections, setDetections] = useState({})

  const { monitorOrder, setMonitorOrder, toggleCamera, resetConfig } = useMonitorStore()

  const maxLevel = user?.max_security_level ?? 99

  // 카메라 목록/상태 폴링 (5초마다) — 백엔드 reconciler가 감지한 ERROR 등
  // 상태 변화를 새로고침 없이 화면에 반영하기 위함
  useEffect(() => {
    const poll = () => {
      cameraApi.getAll().then(data => {
        const accessible = data.filter(c => !c.security_level || c.security_level <= maxLevel)
        setCameras(accessible)
      }).catch(() => {})
    }
    poll()
    const timer = setInterval(poll, 5000)
    return () => clearInterval(timer)
  }, [maxLevel])

  // 카메라 목록 로드 후 선택 카메라 결정: 마이페이지 등에서 특정 카메라 진입 요청(focusCameraId)이 있으면
  // 그 카메라를, 없으면 기존 선택을 유지하고 아직 아무 것도 선택 안 됐으면 첫 번째 카메라를 기본 선택
  useEffect(() => {
    if (!cameras.length) return
    if (focusCameraId) {
      const target = cameras.find(c => c.id === focusCameraId)
      if (target) {
        setSelectedCam(target)
        onFocusCameraHandled?.()
        return
      }
      onFocusCameraHandled?.()
    }
    setSelectedCam(prev => prev ?? cameras[0])
  }, [cameras, focusCameraId])

  // LPR 결과 폴링 (3초마다)
  useEffect(() => {
    const poll = () => {
      cameraApi.getLprLatest()
        .then(data => setLprPlates(data))
        .catch(() => {})
    }
    poll()
    const timer = setInterval(poll, 3000)
    return () => clearInterval(timer)
  }, [])

  // AI 검출 박스 폴링 (2초마다) — CCTV 타일 오버레이
  useEffect(() => {
    const poll = () => {
      cameraApi.getDetectionsLatest()
        .then(data => setDetections(data || {}))
        .catch(() => {})
    }
    poll()
    const timer = setInterval(poll, 2000)
    return () => clearInterval(timer)
  }, [])

  const layout = GRID_LAYOUTS[selectedLayout]
  const camMap = Object.fromEntries(cameras.map(c => [c.id, c]))

  // 편성 목록: monitorOrder 순서대로 카메라 객체 조회
  const scheduledCams = monitorOrder.map(id => camMap[id]).filter(Boolean)

  // 카메라 목록: 편성되지 않은 카메라, 필터 적용
  const unscheduledCams = cameras.filter(c =>
    (listFilter === 'all' || c.status === listFilter) && !monitorOrder.includes(c.id)
  )

  // 그리드 표시 대상: 편성 목록이 있으면 편성 순서, 없으면 전체 슬라이스
  const displayCams = scheduledCams.length > 0
    ? scheduledCams
    : cameras.slice(0, layout.count)

  // 그리드 행 수 계산
  const rowCount = Math.max(Math.ceil(displayCams.length / layout.cols), 1)

  const handleRefresh = () => {
    if (refreshing) return
    setRefreshing(true)
    setRefreshKey(k => k + 1)
    const errorCams = cameras.filter(c => c.status === 'ERROR')
    Promise.all(errorCams.map(c => cameraApi.setStatus(c.id, true).catch(() => {})))
      .then(() => cameraApi.getAll())
      .then(data => {
        const accessible = data.filter(c => !c.security_level || c.security_level <= maxLevel)
        setCameras(accessible)
      }).finally(() => {
        setTimeout(() => setRefreshing(false), 600)
      })
  }

  const handleRetry = (camId) => {
    cameraApi.setStatus(camId, true)
      .then(() => cameraApi.getAll())
      .then(data => {
        const accessible = data.filter(c => !c.security_level || c.security_level <= maxLevel)
        setCameras(accessible)
        setRefreshKey(k => k + 1)
      })
      .catch(() => {})
  }

  // 신호 3회 재확인 후에도 응답 없을 때 호출됨 — 카메라 상태를 ERROR로 전환
  const handleStreamFail = (camId) => {
    cameraApi.markError(camId)
      .then(() => cameraApi.getAll())
      .then(data => {
        const accessible = data.filter(c => !c.security_level || c.security_level <= maxLevel)
        setCameras(accessible)
      })
      .catch(() => {})
  }

  const handleCameraRegister = (data) => {
    cameraApi.add(data).then(newCam => {
      setCameras(prev => [...prev, newCam])
    })
  }

  const handleCameraDelete = (e, cam) => {
    e.stopPropagation()
    if (!window.confirm(`'${cam.name}' 카메라를 삭제하시겠습니까?`)) return
    cameraApi.remove(cam.id).then(() => {
      setCameras(prev => prev.filter(c => c.id !== cam.id))
      if (monitorOrder.includes(cam.id)) toggleCamera(cam.id)
      if (selectedCam?.id === cam.id) setSelectedCam(null)
    }).catch(() => {})
  }

  // 드래그 앤 드롭 — 편성 목록 순서 변경
  const onDragStart = (e, id) => {
    setDragId(id)
    e.dataTransfer.effectAllowed = 'move'
  }
  const onDragOver = (e, id) => {
    e.preventDefault()
    if (id !== dragId) setDragOverId(id)
  }
  const onDrop = (e, id) => {
    e.preventDefault()
    if (dragId == null || dragId === id) { setDragId(null); setDragOverId(null); return }
    const order = [...monitorOrder]
    const from = order.indexOf(dragId)
    const to = order.indexOf(id)
    order.splice(from, 1)
    order.splice(to, 0, dragId)
    setMonitorOrder(order)
    setDragId(null)
    setDragOverId(null)
  }
  const onDragEnd = () => { setDragId(null); setDragOverId(null) }

  return (
    <div className="content" style={{ flexDirection: 'row', gap: 14, padding: '16px 18px', overflow: 'hidden' }}>
      {showRegisterModal && (
        <CameraRegisterModal
          user={user}
          cameras={cameras}
          onClose={() => setShowRegisterModal(false)}
          onSave={handleCameraRegister}
        />
      )}

      {/* ── 사이드바 ── */}
      <aside className="mon-sidebar" style={{ width: 260, minWidth: 260 }}>

        {/* 편성 목록 */}
        <div className="mon-section">
          <div className="section-header">
            <div className="section-title">
              <Camera size={14} color="#00d4ff" />
              <span>편성 목록</span>
              <span className="section-badge">{monitorOrder.length}</span>
            </div>
            {monitorOrder.length > 0 && (
              <button className="text-btn" onClick={resetConfig}>초기화</button>
            )}
          </div>

          {monitorOrder.length === 0 ? (
            <div className="mon-empty-hint">
              아래 목록에서 + 버튼으로<br />카메라를 추가하세요
            </div>
          ) : (
            <div className="mon-lineup-list">
              {monitorOrder.map((id, idx) => {
                const cam = camMap[id]
                if (!cam) return null
                return (
                  <div
                    key={id}
                    className={`mon-lineup-item ${dragOverId === id ? 'drag-over' : ''} ${dragId === id ? 'dragging' : ''}`}
                    draggable
                    onDragStart={e => onDragStart(e, id)}
                    onDragOver={e => onDragOver(e, id)}
                    onDrop={e => onDrop(e, id)}
                    onDragEnd={onDragEnd}
                    onClick={() => setSelectedCam(cam)}
                  >
                    <GripVertical size={13} color="rgba(0,212,255,0.45)" style={{ flexShrink: 0, cursor: 'grab' }} />
                    <span className="mon-order-num">{idx + 1}</span>
                    <div className="mon-cam-dot" style={{ background: STATUS_COLOR[cam.status], flexShrink: 0 }} />
                    <span className="mon-lineup-name">{cam.name}</span>
                    <button
                      className="mon-remove-btn"
                      title="편성에서 제거"
                      onClick={e => { e.stopPropagation(); toggleCamera(id) }}
                    >
                      <Minus size={11} />
                    </button>
                    <button
                      className="mon-delete-cam-btn"
                      title="카메라 삭제"
                      onClick={e => handleCameraDelete(e, cam)}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="mon-divider" />

        {/* 카메라 목록 */}
        <div className="mon-section" style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="section-header">
            <div className="section-title">
              <Camera size={14} color="rgba(0,212,255,0.6)" />
              <span>카메라 목록</span>
              <span className="section-badge">
                {cameras.filter(c => c.status === 'ONLINE').length}/{cameras.length}
              </span>
            </div>
            <button
              className="add-btn"
              onClick={() => setShowRegisterModal(true)}
            >
              <Plus size={12} /> 추가
            </button>
          </div>

          <div className="mon-filter-tabs">
            {[['all','전체'],['ONLINE','온라인'],['OFFLINE','오프라인']].map(([val, lbl]) => (
              <button key={val} className={`mon-filter-btn ${listFilter === val ? 'active' : ''}`}
                onClick={() => setListFilter(val)}>{lbl}</button>
            ))}
          </div>

          <div className="mon-cam-list">
            {unscheduledCams.map(cam => (
              <button
                key={cam.id}
                className={`mon-cam-item ${selectedCam?.id === cam.id ? 'active' : ''}`}
                onClick={() => setSelectedCam(cam)}
              >
                <div className="mon-cam-dot" style={{ background: STATUS_COLOR[cam.status] }} />
                <div className="mon-cam-info">
                  <span className="mon-cam-name">{cam.name}</span>
                  <span className="mon-cam-meta">{cam.location || '—'}</span>
                </div>
                {cam.alert && <AlertTriangle size={13} color="#ef4444" style={{ flexShrink: 0 }} />}
                <button
                  className="mon-add-cam-btn"
                  title="편성에 추가"
                  onClick={e => { e.stopPropagation(); toggleCamera(cam.id) }}
                >
                  <Plus size={13} />
                </button>
                <button
                  className="mon-delete-cam-btn"
                  title="카메라 삭제"
                  onClick={e => handleCameraDelete(e, cam)}
                >
                  <Trash2 size={13} />
                </button>
              </button>
            ))}
            {unscheduledCams.length === 0 && cameras.length > 0 && (
              <div style={{ padding: '14px 10px', textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>
                {listFilter === 'all' ? '모든 카메라가 편성됨' : '해당 카메라 없음'}
              </div>
            )}
          </div>
        </div>

      </aside>

      {/* ── 메인 그리드 + PTZ ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>

        {/* 툴바 */}
        <div className="mon-toolbar">
          <div className="section-title">
            <Camera size={16} color="#00d4ff" />
            <span>실시간 모니터링</span>
            {scheduledCams.length > 0 && (
              <span className="section-badge" style={{ background: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.25)', color: '#10b981' }}>
                편성 {scheduledCams.length}채널
              </span>
            )}
            <div className="live-indicator" style={{ marginLeft: 4 }}>
              <span className="live-dot sm" /> LIVE
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              className="add-btn"
              onClick={() => setShowRegisterModal(true)}
            >
              <Plus size={13} /> 카메라 추가
            </button>
            <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>열 수</span>
            <div className="grid-controls">
              {GRID_LAYOUTS.map((l, i) => (
                <button key={i} className={`grid-btn ${selectedLayout === i ? 'active' : ''}`}
                  onClick={() => setSelectedLayout(i)}>{l.label}</button>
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

        {/* 카메라 그리드 */}
        <div
          className="mon-grid"
          style={{
            gridTemplateColumns: `repeat(${layout.cols}, 1fr)`,
            gridTemplateRows: `repeat(${rowCount}, 1fr)`,
            gridAutoRows: '1fr',
            overflowY: 'auto',
          }}
        >
          {displayCams.map((cam, i) => (
            <CameraFeed
              key={cam.id}
              cam={cam}
              index={i}
              selected={selectedCam?.id === cam.id}
              onClick={() => setSelectedCam(cam)}
              refreshKey={refreshKey}
              lprPlate={lprPlates[cam.id] || null}
              detections={detections[cam.id]?.boxes || null}
              onRetry={handleRetry}
              onStreamFail={handleStreamFail}
            />
          ))}
          {displayCams.length === 0 && (
            <div style={{
              gridColumn: `span ${layout.cols}`,
              display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center',
              gap: 14, color: 'var(--text-dim)',
            }}>
              <Camera size={40} color="rgba(0,212,255,0.3)" />
              <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>편성된 카메라가 없습니다</span>
              <span style={{ fontSize: 13.5 }}>왼쪽 목록에서 + 버튼으로 카메라를 추가하세요</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
