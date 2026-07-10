import { useState } from 'react'
import { CheckCircle, XCircle } from 'lucide-react'

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

const selectStyle = {
  width: '100%', boxSizing: 'border-box',
  background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 8,
  padding: '8px 12px', fontSize: 12, color: '#e2e8f0', outline: 'none',
  fontFamily: 'inherit',
}

// 입출차 페어링용 짝 카메라 선택 — 계정의 카메라 리스트에서 골라 실시간 화면으로 확인 후 지정한다.
export default function PairCameraSelect({ cameras = [], value, onChange, excludeId }) {
  const [streamError, setStreamError] = useState(false)

  const candidates = cameras.filter(c => String(c.id) !== String(excludeId))
  const selected = candidates.find(c => String(c.id) === String(value))

  return (
    <div>
      <select
        value={value ?? ''}
        onChange={e => { onChange(e.target.value); setStreamError(false) }}
        style={selectStyle}
      >
        <option value="">선택 안 함</option>
        {candidates.map(c => (
          <option key={c.id} value={c.id}>
            {c.name}{c.location ? ` · ${c.location}` : ''}{c.status !== 'ONLINE' ? ' (오프라인)' : ''}
          </option>
        ))}
      </select>

      {candidates.length === 0 && (
        <div style={{ marginTop: 6, fontSize: 10.5, color: '#334155' }}>
          계정에 등록된 다른 카메라가 없습니다. 짝 카메라를 먼저 등록해 주세요.
        </div>
      )}

      {selected && (
        <div style={{ marginTop: 8, borderRadius: 8, overflow: 'hidden', border: '1px solid rgba(0,212,255,0.25)' }}>
          <div style={{ position: 'relative', aspectRatio: '16/9', background: '#000' }}>
            {streamError || !selected.rtsp ? (
              <div style={{
                position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', gap: 6, color: '#475569',
              }}>
                <XCircle size={18} color="#475569" />
                <span style={{ fontSize: 10 }}>미리보기를 불러올 수 없습니다</span>
              </div>
            ) : (
              <img
                src={`${BASE_URL}/api/camera/preview/stream?rtsp=${encodeURIComponent(selected.rtsp)}`}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                alt={`${selected.name} 실시간 스트림`}
                onError={() => setStreamError(true)}
              />
            )}
            <span style={{
              position: 'absolute', top: 6, left: 6,
              fontSize: 9, color: '#e2e8f0', fontWeight: 600,
              background: 'rgba(0,0,0,0.55)', padding: '2px 7px', borderRadius: 4,
            }}>
              {selected.name}
            </span>
          </div>
          <div style={{
            padding: '5px 9px', background: 'rgba(0,212,255,0.06)',
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            {selected.status === 'ONLINE'
              ? <CheckCircle size={11} color="#10b981" />
              : <XCircle size={11} color="#64748b" />}
            <span style={{ fontSize: 10.5, color: selected.status === 'ONLINE' ? '#10b981' : '#64748b' }}>
              {selected.location || '설치 위치 미입력'} · {selected.status === 'ONLINE' ? '온라인' : '오프라인'}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
