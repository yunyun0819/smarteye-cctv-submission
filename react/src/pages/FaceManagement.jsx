/**
 * 출입 인물 관리 (안면 인식 등록) — 출입구(entrance) 카메라 보유 시 노출.
 *
 * 사진 + 이름을 등록하면 Spring이 camera_registered_face에 PENDING으로 저장하고,
 * FastAPI 임베딩 워커가 얼굴 검출 → SFace 임베딩 계산 후 READY/FAILED로 전환한다.
 * PENDING 항목이 있는 동안 5초 폴링으로 상태를 갱신한다.
 */
import { useState, useEffect, useRef } from 'react'
import {
  ScanFace, UserPlus, Trash2, Upload, CheckCircle2,
  Clock, XCircle, Users,
} from 'lucide-react'
import { faceApi } from '../api'

const STATUS_META = {
  READY:   { label: '인식 가능',  color: '#10b981', Icon: CheckCircle2 },
  PENDING: { label: '분석 중',    color: '#f59e0b', Icon: Clock },
  FAILED:  { label: '등록 실패',  color: '#ef4444', Icon: XCircle },
}

export default function FaceManagement() {
  const [faces, setFaces] = useState([])
  const [newName, setNewName] = useState('')
  const [newImage, setNewImage] = useState(null) // base64 data URL
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const fileRef = useRef(null)

  const load = () => faceApi.getAll().then(setFaces).catch(() => {})

  useEffect(() => { load() }, [])

  // PENDING(임베딩 계산 대기) 항목이 있으면 5초마다 상태 갱신
  useEffect(() => {
    if (!faces.some(f => f.status === 'PENDING')) return
    const timer = setInterval(load, 5000)
    return () => clearInterval(timer)
  }, [faces])

  const handleFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 4 * 1024 * 1024) {
      setError('사진은 4MB 이하만 업로드할 수 있습니다.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => { setNewImage(reader.result); setError('') }
    reader.readAsDataURL(file)
  }

  const handleAdd = () => {
    if (!newName.trim()) { setError('인물 이름을 입력하세요.'); return }
    if (!newImage) { setError('얼굴 사진을 선택하세요.'); return }
    setSaving(true)
    faceApi.add({ personName: newName.trim(), imageBase64: newImage })
      .then(item => {
        setFaces(prev => [item, ...prev])
        setNewName('')
        setNewImage(null)
        setError('')
        if (fileRef.current) fileRef.current.value = ''
      })
      .catch(err => setError(err?.response?.data?.message || '등록에 실패했습니다.'))
      .finally(() => setSaving(false))
  }

  const handleRemove = (face) => {
    if (!window.confirm(`'${face.personName}' 인물을 삭제하시겠습니까?`)) return
    faceApi.remove(face.id).then(() => {
      setFaces(prev => prev.filter(f => f.id !== face.id))
    }).catch(() => {})
  }

  const readyCnt = faces.filter(f => f.status === 'READY').length
  const pendingCnt = faces.filter(f => f.status === 'PENDING').length
  const failedCnt = faces.filter(f => f.status === 'FAILED').length

  return (
    <div className="content">
      {/* KPI */}
      <div className="kpi-row">
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.25)' }}>
            <Users size={18} color="#8b5cf6" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#8b5cf6' }}>{faces.length}명</div>
            <div className="kpi-label">등록 인물</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)' }}>
            <CheckCircle2 size={18} color="#10b981" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#10b981' }}>{readyCnt}명</div>
            <div className="kpi-label">인식 가능</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)' }}>
            <Clock size={18} color="#f59e0b" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#f59e0b' }}>{pendingCnt}명</div>
            <div className="kpi-label">분석 중</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)' }}>
            <XCircle size={18} color="#ef4444" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#ef4444' }}>{failedCnt}명</div>
            <div className="kpi-label">등록 실패</div>
          </div>
        </div>
      </div>

      <section className="cam-section" style={{ flex: 1 }}>
        <div className="section-header">
          <div className="section-title">
            <ScanFace size={14} color="#8b5cf6" />
            <span>등록 인물 목록</span>
            <span className="section-badge" style={{ background: 'rgba(139,92,246,0.1)', borderColor: 'rgba(139,92,246,0.25)', color: '#8b5cf6' }}>
              {faces.length}명
            </span>
          </div>
        </div>

        {/* 등록 폼 */}
        <div className="blacklist-add-form">
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 8 }}>
            새 인물 등록 — 정면 얼굴이 선명한 사진일수록 인식률이 높습니다
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="search-box" style={{ width: 180 }}>
              <UserPlus size={12} color="#64748b" />
              <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="인물 이름 (예: 홍길동)" />
            </div>
            <label
              className="add-btn"
              style={{ background: 'rgba(139,92,246,0.12)', borderColor: 'rgba(139,92,246,0.4)', color: '#8b5cf6', cursor: 'pointer' }}
            >
              <Upload size={13} /> 사진 선택
              <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} style={{ display: 'none' }} />
            </label>
            {newImage && (
              <img src={newImage} alt="미리보기"
                style={{ width: 42, height: 42, objectFit: 'cover', borderRadius: 6, border: '1px solid rgba(139,92,246,0.4)' }} />
            )}
            <button className="add-btn" onClick={handleAdd} disabled={saving}>
              <UserPlus size={13} /> {saving ? '등록 중…' : '등록'}
            </button>
            {error && <span style={{ fontSize: 11, color: '#ef4444' }}>{error}</span>}
          </div>
        </div>

        <table className="vehicle-table">
          <thead>
            <tr>
              <th>사진</th><th>이름</th><th>상태</th><th>등록일</th><th>관리</th>
            </tr>
          </thead>
          <tbody>
            {faces.map(face => {
              const meta = STATUS_META[face.status] || STATUS_META.PENDING
              return (
                <tr key={face.id}>
                  <td>
                    {face.image
                      ? <img src={face.image} alt={face.personName}
                          style={{ width: 38, height: 38, objectFit: 'cover', borderRadius: '50%', border: `1.5px solid ${meta.color}50` }} />
                      : <ScanFace size={20} color="#64748b" />
                    }
                  </td>
                  <td style={{ color: '#e2e8f0', fontSize: 12, fontWeight: 600 }}>{face.personName}</td>
                  <td>
                    <span style={{ fontSize: 11, color: meta.color, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <meta.Icon size={11} /> {meta.label}
                      {face.status === 'FAILED' && face.error && (
                        <span style={{ color: '#94a3b8' }}>— {face.error}</span>
                      )}
                    </span>
                  </td>
                  <td className="mono" style={{ fontSize: 11 }}>{face.addedDate || '—'}</td>
                  <td>
                    <button className="del-btn" onClick={() => handleRemove(face)}>
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              )
            })}
            {faces.length === 0 && (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', color: '#64748b', fontSize: 12, padding: 24 }}>
                  등록된 인물이 없습니다. 얼굴 사진을 등록하면 출입구 카메라가 등록 인물을 인식합니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}
