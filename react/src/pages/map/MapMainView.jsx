import { useState } from 'react'
import { Map, Camera, Plus } from 'lucide-react'
import CameraMapIcon from './CameraMapIcon'

export default function MapMainView({
  floors,
  selectedFloorId,
  setSelectedFloorId,
  placements,
  cameras,
  showEventOverlay = false,
  eventsByCamera = new Map(),
  onOpenEventDetail,
  onGoPlacement,
  onGoRegistration,
}) {
  const selectedFloor = floors.find(f => f.id === selectedFloorId)
  const currentPlacements = (placements[selectedFloorId] ?? []).map((p, i) => ({
    ...p,
    _pid: p._pid ?? `pid-ro-${i}`,
  }))

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0, background: 'var(--bg-root)' }}>

      {/* ── 좌측 패널: 층 선택 ── */}
      <div style={{
        width: 160, minWidth: 160, borderRight: '1px solid var(--border)',
        display: 'flex', flexDirection: 'column',
      }}>
        <div className="nav-section-label">층 선택</div>

        {floors.length === 0 && (
          <div style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-muted)' }}>
            등록된 지도 없음
          </div>
        )}

        {floors.map(f => (
          <button
            key={f.id}
            onClick={() => setSelectedFloorId(f.id)}
            style={{
              padding: '9px 16px', textAlign: 'left', fontSize: 13,
              background: f.id === selectedFloorId ? 'rgba(0,212,255,0.08)' : 'transparent',
              color: f.id === selectedFloorId ? 'var(--cyan)' : 'var(--text-secondary)',
              border: 'none',
              borderLeft: f.id === selectedFloorId ? '2px solid var(--cyan)' : '2px solid transparent',
              cursor: 'pointer', transition: 'background 0.15s',
            }}
          >
            {f.name}
          </button>
        ))}
      </div>

      {/* ── 메인 영역 ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* 툴바 */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '8px 16px', borderBottom: '1px solid var(--border)',
          background: 'var(--bg-card)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Map size={14} color="var(--cyan)" />
            <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
              {selectedFloor?.name ?? '지도 없음'}
            </span>
            {selectedFloor && (
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                · 카메라 {currentPlacements.length}개
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="add-btn"
              onClick={onGoPlacement}
              disabled={!selectedFloor?.imageDataUrl}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px' }}
              title={!selectedFloor?.imageDataUrl ? '지도 이미지를 먼저 등록하세요' : undefined}
            >
              <Camera size={13} /> 카메라 배치
            </button>
            <button
              onClick={onGoRegistration}
              style={{
                display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px',
                fontSize: 12, borderRadius: 6, cursor: 'pointer',
                border: '1px solid var(--border)', background: 'transparent',
                color: 'var(--text-secondary)',
                transition: 'border-color 0.15s, color 0.15s',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--cyan)'; e.currentTarget.style.color = 'var(--cyan)' }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-secondary)' }}
            >
              <Plus size={13} /> 지도 등록
            </button>
          </div>
        </div>

        {/* 지도 뷰 */}
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
          {floors.length === 0 ? (
            /* 지도 없을 때 */
            <EmptyState
              icon={<Map size={52} strokeWidth={1} />}
              message="등록된 지도가 없습니다"
              action={{ label: '지도 등록', onClick: onGoRegistration }}
            />
          ) : !selectedFloor?.imageDataUrl ? (
            /* 선택된 지도에 이미지 없을 때 */
            <EmptyState
              icon={<Camera size={52} strokeWidth={1} />}
              message={`${selectedFloor?.name ?? '이 층'}에 이미지가 없습니다`}
              sub="지도 등록에서 이미지를 업로드하세요"
              action={{ label: '지도 등록', onClick: onGoRegistration }}
            />
          ) : (
            /* 지도 + 카메라 아이콘 오버레이 */
            <div style={{ position: 'relative', width: '100%', height: '100%' }}>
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
              {currentPlacements.map(p => {
                const cam = cameras.find(c => c.id === p.cameraId)
                return (
                  <CameraMapIcon
                    key={p._pid}
                    x={p.x}
                    y={p.y}
                    rotation={p.rotation}
                    cameraName={cam?.name ?? '카메라'}
                    readonly
                  />
                )
              })}
              {showEventOverlay && currentPlacements
                .filter(p => eventsByCamera.has(p.cameraId))
                .map(p => (
                  <EventLocationMarker
                    key={`evt-${p._pid}`}
                    x={p.x}
                    y={p.y}
                    events={eventsByCamera.get(p.cameraId)}
                    onOpenDetail={onOpenEventDetail}
                  />
                ))
              }
              {currentPlacements.length === 0 && (
                <div style={{
                  position: 'absolute', inset: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  pointerEvents: 'none',
                }}>
                  <div style={{
                    background: 'rgba(10,16,32,0.75)',
                    padding: '12px 24px', borderRadius: 8,
                    fontSize: 13, color: 'var(--text-muted)',
                    border: '1px dashed var(--border)',
                  }}>
                    카메라 배치 버튼을 눌러 카메라를 배치하세요
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// 최근 이벤트가 발생한 카메라 위치를 도면 위에 점으로 표시 (지도 위 이벤트 위치 표시 토글이 켜졌을 때)
// 마우스를 올리면 건수, 클릭하면 이벤트 목록이 뜨고 목록 항목 클릭 시 상세 모달로 이동
function EventLocationMarker({ x, y, events, onOpenDetail }) {
  const [hover, setHover] = useState(false)
  const [open, setOpen] = useState(false)

  return (
    <div
      style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)', zIndex: 30 }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div
        onClick={e => { e.stopPropagation(); setOpen(o => !o) }}
        style={{ cursor: 'pointer', position: 'relative' }}
      >
        <span className="event-location-ping" style={{
          display: 'block', width: 16, height: 16, borderRadius: '50%',
          background: 'rgba(239,68,68,0.9)', boxShadow: '0 0 0 4px rgba(239,68,68,0.3)',
        }} />

        {hover && !open && (
          <div style={{
            position: 'absolute', bottom: '100%', left: '50%', transform: 'translateX(-50%)', marginBottom: 8,
            background: 'rgba(10,16,32,0.92)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 6,
            padding: '4px 10px', fontSize: 11, color: '#f87171', whiteSpace: 'nowrap', pointerEvents: 'none',
          }}>
            최근 이벤트 {events.length}건
          </div>
        )}

        {open && (
          <div style={{
            position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', marginTop: 8,
            background: '#0f1923', border: '1px solid #1e2d3d', borderRadius: 8,
            width: 220, maxHeight: 220, overflowY: 'auto', zIndex: 40,
            boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          }}>
            {events.map(ev => (
              <button
                key={ev.id}
                onClick={e => { e.stopPropagation(); onOpenDetail?.(ev); setOpen(false) }}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none',
                  borderBottom: '1px solid rgba(255,255,255,0.06)', padding: '8px 10px', cursor: 'pointer',
                }}
              >
                <div style={{ fontSize: 12, color: '#e2e8f0' }}>{ev.title}</div>
                <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
                  {ev.createdAt ? new Date(ev.createdAt).toLocaleString('ko-KR') : '-'}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function EmptyState({ icon, message, sub, action }) {
  return (
    <div style={{
      height: '100%', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      color: 'var(--text-muted)', gap: 12,
    }}>
      {icon}
      <span style={{ fontSize: 14 }}>{message}</span>
      {sub && <span style={{ fontSize: 12 }}>{sub}</span>}
      {action && (
        <button
          className="add-btn"
          onClick={action.onClick}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px', marginTop: 4 }}
        >
          <Plus size={13} /> {action.label}
        </button>
      )}
    </div>
  )
}
