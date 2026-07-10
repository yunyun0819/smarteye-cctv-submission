/**
 * CCTV 타일 위 AI 검출 결과 오버레이.
 * FastAPI detection_cache가 주는 백분율 좌표 박스({x,y,w,h,label,kind,alert})를
 * 그대로 absolute div로 그린다 (GET /api/cameras/detections/latest 폴링 결과).
 */

const KIND_COLORS = {
  person: '#00d4ff',
  vehicle: '#f59e0b',
  plate: '#f59e0b',
  face: '#8b5cf6',
}

export default function DetectionOverlay({ boxes }) {
  if (!boxes?.length) return null
  return boxes.map((b, i) => {
    const color = b.alert ? '#ef4444' : (KIND_COLORS[b.kind] || '#22c55e')
    return (
      <div
        key={i}
        className="bbox"
        style={{
          left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%`,
          borderColor: color,
        }}
      >
        <div className="bbox-label" style={{ color }}>{b.label}</div>
      </div>
    )
  })
}
