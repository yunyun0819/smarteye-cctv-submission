import { useState, useEffect, useRef, useCallback } from 'react'
import { CheckCircle, Camera, X, RotateCcw } from 'lucide-react'
import { mapApi } from '../../api'
import CameraMapIcon from './CameraMapIcon'

const withPid = (list) => list.map((p, i) => ({ ...p, _pid: p._pid ?? `pid-${i}` }))

export default function CameraPlacementView({
  floors,
  selectedFloorId,
  setSelectedFloorId,
  placements,
  cameras,
  onSave,
  onCancel,
}) {
  // 현재 배치 중인 데이터 (floorId별로 보관)
  const [localPlacements, setLocalPlacements] = useState(() => withPid(placements[selectedFloorId] ?? []))
  // 아직 서버에서 배치를 못 받아온 층이면 저장을 막는다 — 빈 배열로 시작한 상태에서
  // '완료'를 누르면 일괄 치환 저장이 기존 배치를 전부 지워버리기 때문
  const [loading, setLoading] = useState(placements[selectedFloorId] === undefined)

  const [selectedPid, setSelectedPid] = useState(null)
  const [draggingPid, setDraggingPid] = useState(null)
  const dragOffsetRef = useRef({ x: 0, y: 0 })
  const mapRef = useRef(null)

  const selectedFloor = floors.find(f => f.id === selectedFloorId)

  // 미로드 층 진입 시 서버에서 기존 배치를 받아와 초기화
  useEffect(() => {
    if (placements[selectedFloorId] !== undefined) return
    let cancelled = false
    mapApi.getPlacements(selectedFloorId).then(items => {
      if (cancelled) return
      setLocalPlacements(withPid(items ?? []))
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [selectedFloorId, placements])

  // 층 전환: 로드된 층이면 props에서 즉시 초기화, 아니면 위 effect가 서버에서 받아올 때까지 저장 잠금
  const handleFloorSelect = (floorId) => {
    setSelectedFloorId(floorId)
    setSelectedPid(null)
    const base = placements[floorId]
    if (base !== undefined) {
      setLocalPlacements(withPid(base))
      setLoading(false)
    } else {
      setLocalPlacements([])
      setLoading(true)
    }
  }

  // 카메라 클릭 → 지도 중앙에 추가 (이미 배치된 경우 무시)
  const addCamera = (camera) => {
    const already = localPlacements.some(p => p.cameraId === camera.id)
    if (already) return
    setLocalPlacements(prev => [
      ...prev,
      { _pid: `pid-${Date.now()}`, cameraId: camera.id, x: 50, y: 50, rotation: 0 },
    ])
  }

  // 배치된 카메라 mousedown → 드래그 시작
  const handleMouseDown = useCallback((e, pid) => {
    e.preventDefault()
    e.stopPropagation()
    setSelectedPid(pid)
    setDraggingPid(pid)

    const rect = mapRef.current?.getBoundingClientRect()
    const p = localPlacements.find(lp => lp._pid === pid)
    if (rect && p) {
      const iconX = rect.left + (p.x / 100) * rect.width
      const iconY = rect.top + (p.y / 100) * rect.height
      dragOffsetRef.current = { x: e.clientX - iconX, y: e.clientY - iconY }
    }
  }, [localPlacements])

  const handleMouseMove = useCallback((e) => {
    if (!draggingPid) return
    const rect = mapRef.current?.getBoundingClientRect()
    if (!rect) return
    const x = Math.min(98, Math.max(2, ((e.clientX - dragOffsetRef.current.x - rect.left) / rect.width) * 100))
    const y = Math.min(98, Math.max(2, ((e.clientY - dragOffsetRef.current.y - rect.top) / rect.height) * 100))
    setLocalPlacements(prev => prev.map(p => p._pid === draggingPid ? { ...p, x, y } : p))
  }, [draggingPid])

  const handleMouseUp = useCallback(() => {
    setDraggingPid(null)
  }, [])

  // 마우스 휠 → 선택된 카메라 회전
  const handleWheel = useCallback((e) => {
    if (!selectedPid) return
    e.preventDefault()
    const delta = e.deltaY > 0 ? 10 : -10
    setLocalPlacements(prev =>
      prev.map(p => p._pid === selectedPid
        ? { ...p, rotation: ((p.rotation ?? 0) + delta + 360) % 360 }
        : p
      )
    )
  }, [selectedPid])

  const removeSelected = () => {
    setLocalPlacements(prev => prev.filter(p => p._pid !== selectedPid))
    setSelectedPid(null)
  }

  const handleSave = async () => {
    if (loading) return // 기존 배치 로드 전 저장하면 빈 목록으로 덮어써 유실됨
    const toSave = localPlacements.map(({ _pid, ...rest }) => rest)
    await onSave(selectedFloorId, toSave)
  }

  const placedIds = new Set(localPlacements.map(p => p.cameraId))

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0, background: 'var(--bg-root)' }}>

      {/* ── 좌측 패널: 층 선택 + 카메라 목록 ── */}
      <div style={{
        width: 170, minWidth: 170, borderRight: '1px solid var(--border)',
        display: 'flex', flexDirection: 'column',
      }}>
        {/* 층 선택 */}
        <div className="nav-section-label">층 선택</div>
        {floors.map(f => (
          <button
            key={f.id}
            onClick={() => handleFloorSelect(f.id)}
            style={{
              padding: '8px 16px', textAlign: 'left', fontSize: 13,
              background: f.id === selectedFloorId ? 'rgba(0,212,255,0.08)' : 'transparent',
              color: f.id === selectedFloorId ? 'var(--cyan)' : 'var(--text-secondary)',
              border: 'none',
              borderLeft: f.id === selectedFloorId ? '2px solid var(--cyan)' : '2px solid transparent',
              cursor: 'pointer',
            }}
          >
            {f.name}
          </button>
        ))}

        <div style={{ height: 1, background: 'var(--border)', margin: '8px 0' }} />

        {/* 등록된 카메라 목록 */}
        <div className="nav-section-label">카메라 목록</div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {cameras.map(c => {
            const placed = placedIds.has(c.id)
            return (
              <button
                key={c.id}
                onClick={() => addCamera(c)}
                disabled={placed}
                title={placed ? '이미 배치됨' : '클릭하여 지도에 추가'}
                style={{
                  width: '100%', padding: '7px 10px 7px 12px',
                  display: 'flex', alignItems: 'center', gap: 7,
                  background: placed ? 'rgba(16,185,129,0.06)' : 'transparent',
                  color: placed ? '#10b981' : 'var(--text-secondary)',
                  border: 'none',
                  borderLeft: placed ? '2px solid #10b981' : '2px solid transparent',
                  textAlign: 'left', fontSize: 12,
                  cursor: placed ? 'default' : 'pointer',
                  opacity: placed ? 0.7 : 1,
                }}
              >
                <Camera size={12} />
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {c.name}
                </span>
                {placed && <span style={{ fontSize: 9, color: '#10b981', flexShrink: 0 }}>배치됨</span>}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── 메인 영역 ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* 툴바 */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '8px 16px', borderBottom: '1px solid var(--border)',
          background: 'var(--bg-card)',
        }}>
          <span style={{ fontSize: 13, color: 'var(--cyan)', fontWeight: 600, letterSpacing: 1 }}>
            카메라 배치 모드
          </span>

          <div style={{ flex: 1 }} />

          {/* 선택된 카메라 조작 버튼 */}
          {selectedPid && (
            <>
              <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <RotateCcw size={11} /> 스크롤로 회전
              </span>
              <button
                onClick={removeSelected}
                style={{
                  display: 'flex', alignItems: 'center', gap: 5,
                  padding: '5px 12px', fontSize: 12, borderRadius: 6,
                  border: '1px solid #ef4444', background: 'transparent',
                  color: '#ef4444', cursor: 'pointer',
                }}
              >
                <X size={12} /> 제거
              </button>
            </>
          )}

          <button
            className="add-btn"
            onClick={handleSave}
            disabled={loading}
            title={loading ? '기존 배치를 불러오는 중입니다' : undefined}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 18px', opacity: loading ? 0.5 : 1 }}
          >
            <CheckCircle size={13} /> {loading ? '불러오는 중…' : '완료'}
          </button>
        </div>

        {/* 지도 영역 */}
        <div
          ref={mapRef}
          style={{
            flex: 1, position: 'relative', overflow: 'hidden',
            cursor: draggingPid ? 'grabbing' : 'default',
          }}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          onClick={() => setSelectedPid(null)}
        >
          {!selectedFloor?.imageDataUrl ? (
            <div style={{
              height: '100%', display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center',
              color: 'var(--text-muted)', gap: 12,
            }}>
              <Camera size={52} strokeWidth={1} />
              <span style={{ fontSize: 14 }}>지도 등록에서 이미지를 먼저 등록해주세요</span>
            </div>
          ) : (
            <>
              <img
                src={selectedFloor.imageDataUrl}
                alt={selectedFloor.name}
                draggable={false}
                style={{
                  width: '100%', height: '100%',
                  objectFit: 'contain', display: 'block',
                  pointerEvents: 'none',
                }}
              />
              {/* 배치된 카메라 아이콘들 */}
              {localPlacements.map(p => {
                const cam = cameras.find(c => c.id === p.cameraId)
                return (
                  <CameraMapIcon
                    key={p._pid}
                    x={p.x}
                    y={p.y}
                    rotation={p.rotation}
                    cameraName={cam?.name ?? '카메라'}
                    selected={selectedPid === p._pid}
                    onMouseDown={e => handleMouseDown(e, p._pid)}
                    onClick={e => { e.stopPropagation(); setSelectedPid(p._pid) }}
                  />
                )
              })}
              {/* 안내 메시지 (카메라 없을 때) */}
              {localPlacements.length === 0 && (
                <div style={{
                  position: 'absolute', inset: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  pointerEvents: 'none',
                }}>
                  <div style={{
                    background: 'rgba(10,16,32,0.75)',
                    padding: '12px 24px', borderRadius: 8, fontSize: 13,
                    color: 'var(--text-muted)', border: '1px dashed var(--border)',
                  }}>
                    좌측 카메라 목록을 클릭하여 지도에 배치하세요
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
