import { useRef } from 'react'
import { RotateCcw } from 'lucide-react'

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

// 카메라 미리보기 이미지 위에 클릭으로 점을 찍어 가상선(2점)/폴리곤(N점, 최소 3점)을 지정하는 에디터.
// 좌표는 이미지 크기와 무관한 상대비율(0~100)로 저장 — CameraPlacementView의 좌표계와 동일한 방식.
export default function ZonePointEditor({ rtspUrl, points, onChange, mode }) {
  const imgRef = useRef(null)
  const maxPoints = mode === 'line' ? 2 : 20
  const streamUrl = `${BASE_URL}/api/camera/preview/stream?rtsp=${encodeURIComponent(rtspUrl)}`

  const handleClick = (e) => {
    if (points.length >= maxPoints) return
    const rect = imgRef.current.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 100
    const y = ((e.clientY - rect.top) / rect.height) * 100
    onChange([...points, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }])
  }

  const pointsAttr = points.map(p => `${p.x},${p.y}`).join(' ')

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 11, color: '#64748b' }}>
          {mode === 'line'
            ? `영상 위를 클릭해 가상선 2점을 지정하세요 (${points.length}/2)`
            : `영상 위를 클릭해 주차구역 폴리곤을 지정하세요 (최소 3점, 현재 ${points.length}점)`}
        </span>
        <button
          type="button"
          onClick={() => onChange([])}
          style={{
            display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#94a3b8',
            background: 'none', border: '1px solid #1e2d3d', borderRadius: 6, padding: '3px 8px', cursor: 'pointer',
          }}
        >
          <RotateCcw size={11} /> 초기화
        </button>
      </div>

      <div
        onClick={handleClick}
        style={{ position: 'relative', aspectRatio: '16/9', borderRadius: 8, overflow: 'hidden', border: '1px solid #1e2d3d', cursor: 'crosshair' }}
      >
        <img ref={imgRef} src={streamUrl} alt="카메라 미리보기" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} viewBox="0 0 100 100" preserveAspectRatio="none">
          {points.length > 1 && (
            <polyline
              points={mode === 'line' ? pointsAttr : `${pointsAttr} ${points[0].x},${points[0].y}`}
              fill={mode === 'line' ? 'none' : 'rgba(0,212,255,0.15)'}
              stroke="#00d4ff"
              strokeWidth={0.5}
              vectorEffect="non-scaling-stroke"
            />
          )}
          {points.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={1.2} fill="#00d4ff" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      </div>
    </div>
  )
}
