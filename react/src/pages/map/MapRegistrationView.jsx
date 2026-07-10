import { useState, useRef } from 'react'
import { Plus, Upload, Save, CheckCircle, Trash2, Image } from 'lucide-react'

export default function MapRegistrationView({
  floors,
  onCreateFloor,
  onUpdateFloor,
  onDeleteFloor,
  onDone,
}) {
  // 로컬 임시 층 목록 (새로 추가한 미저장 항목 포함)
  const [newFloors, setNewFloors] = useState([])
  const tempIdRef = useRef(-1)

  // 현재 편집 중인 층 id
  const [editId, setEditId] = useState(floors[0]?.id ?? null)

  // 편집 중인 이름/이미지 (저장 전 로컬 드래프트)
  const [draftName, setDraftName] = useState(floors[0]?.name ?? '')
  const [draftImage, setDraftImage] = useState(floors[0]?.imageDataUrl ?? null)

  const [saving, setSaving] = useState(false)
  const fileInputRef = useRef(null)

  // 표시할 전체 층 목록 (기존 + 미저장 신규)
  const allFloors = [
    ...floors,
    ...newFloors.map(f => ({ id: f.tempId, name: f.name, imageDataUrl: f.imageDataUrl, _isNew: true })),
  ]

  const isNew = typeof editId === 'number' && editId < 0
  const currentFloor = allFloors.find(f => f.id === editId) ?? null

  const selectFloor = (id) => {
    const f = allFloors.find(fl => fl.id === id)
    setEditId(id)
    setDraftName(f?.name ?? '')
    setDraftImage(f?.imageDataUrl ?? null)
  }

  const addNewFloor = () => {
    const tempId = tempIdRef.current--
    const label = `${allFloors.length + 1}층`
    setNewFloors(prev => [...prev, { tempId, name: label, imageDataUrl: null }])
    setEditId(tempId)
    setDraftName(label)
    setDraftImage(null)
  }

  const handleFileLoad = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => setDraftImage(ev.target.result)
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const handleSave = async () => {
    if (!currentFloor) return
    setSaving(true)
    try {
      if (isNew) {
        const saved = await onCreateFloor({ name: draftName, imageDataUrl: draftImage })
        setNewFloors(prev => prev.filter(f => f.tempId !== editId))
        setEditId(saved.id)
      } else {
        await onUpdateFloor(editId, { name: draftName, imageDataUrl: draftImage })
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (typeof id === 'number' && id < 0) {
      setNewFloors(prev => prev.filter(f => f.tempId !== id))
      const remaining = allFloors.filter(f => f.id !== id)
      selectFloor(remaining[0]?.id ?? null)
      return
    }
    if (!window.confirm('이 지도를 삭제하시겠습니까?')) return
    await onDeleteFloor(id)
    if (editId === id) {
      const remaining = floors.filter(f => f.id !== id)
      selectFloor(remaining[0]?.id ?? null)
    }
  }

  const handleDone = async () => {
    if (currentFloor) await handleSave()
    onDone()
  }

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0, background: 'var(--bg-root)' }}>

      {/* ── 좌측 패널: 층 목록 ── */}
      <div style={{
        width: 170, minWidth: 170, borderRight: '1px solid var(--border)',
        display: 'flex', flexDirection: 'column',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 12px 6px' }}>
          <span style={{ fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
            지도 목록
          </span>
          <button
            onClick={addNewFloor}
            title="지도 추가"
            style={{
              width: 20, height: 20, borderRadius: 4,
              border: '1px solid var(--cyan)', background: 'transparent',
              color: 'var(--cyan)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Plus size={11} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          {allFloors.length === 0 && (
            <div style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-muted)' }}>
              + 버튼으로 추가
            </div>
          )}
          {allFloors.map(f => {
            const active = f.id === editId
            return (
              <div key={f.id} style={{
                display: 'flex', alignItems: 'center',
                background: active ? 'rgba(0,212,255,0.08)' : 'transparent',
                borderLeft: active ? '2px solid var(--cyan)' : '2px solid transparent',
              }}>
                <button
                  onClick={() => selectFloor(f.id)}
                  style={{
                    flex: 1, padding: '9px 10px 9px 12px',
                    textAlign: 'left', fontSize: 13, background: 'transparent', border: 'none',
                    color: active ? 'var(--cyan)' : 'var(--text-secondary)', cursor: 'pointer',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}
                >
                  {f.name || '(이름 없음)'}
                  {f._isNew && (
                    <span style={{ fontSize: 9, color: '#f59e0b', marginLeft: 5 }}>미저장</span>
                  )}
                </button>
                <button
                  onClick={() => handleDelete(f.id)}
                  title="삭제"
                  style={{
                    padding: '0 8px', background: 'transparent', border: 'none',
                    color: '#475569', cursor: 'pointer', flexShrink: 0,
                  }}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* ── 메인 영역 ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* 툴바 */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
          padding: '8px 16px', borderBottom: '1px solid var(--border)',
          background: 'var(--bg-card)',
        }}>
          <span style={{ fontSize: 13, color: 'var(--cyan)', fontWeight: 600, letterSpacing: 1, marginRight: 4 }}>
            지도 등록 모드
          </span>

          <input
            type="file"
            accept="image/*"
            ref={fileInputRef}
            style={{ display: 'none' }}
            onChange={handleFileLoad}
          />

          <button
            className="grid-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={!currentFloor}
            style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', fontSize: 12 }}
          >
            <Upload size={12} /> 파일 불러오기
          </button>

          <input
            type="text"
            value={draftName}
            onChange={e => setDraftName(e.target.value)}
            placeholder="이름 입력"
            disabled={!currentFloor}
            style={{
              padding: '4px 10px', fontSize: 12, borderRadius: 6, width: 120,
              border: '1px solid var(--border)', background: 'var(--bg-root)',
              color: 'var(--text-primary)', outline: 'none',
            }}
          />

          <button
            className="grid-btn"
            onClick={handleSave}
            disabled={!currentFloor || saving}
            style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', fontSize: 12 }}
          >
            <Save size={12} /> {saving ? '저장 중…' : '저장'}
          </button>

          <div style={{ flex: 1 }} />

          <button
            className="add-btn"
            onClick={handleDone}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 18px' }}
          >
            <CheckCircle size={13} /> 완료
          </button>
        </div>

        {/* 이미지 프리뷰 */}
        <div style={{
          flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
          overflow: 'hidden', background: 'var(--bg-root)', padding: 24,
        }}>
          {!currentFloor ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              <Image size={52} strokeWidth={1} style={{ marginBottom: 12 }} />
              <div style={{ fontSize: 14 }}>좌측에서 지도를 선택하거나<br />+ 버튼으로 추가하세요</div>
            </div>
          ) : draftImage ? (
            <img
              src={draftImage}
              alt={draftName}
              style={{
                maxWidth: '100%', maxHeight: '100%',
                objectFit: 'contain', borderRadius: 8,
                border: '1px solid var(--border)',
              }}
            />
          ) : (
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{
                width: '60%', height: '60%', minHeight: 200,
                border: '2px dashed rgba(71,85,105,0.5)', borderRadius: 12,
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', gap: 12,
                cursor: 'pointer', color: 'var(--text-muted)',
                transition: 'border-color 0.2s, background 0.2s',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = 'var(--cyan)'
                e.currentTarget.style.background = 'rgba(0,212,255,0.04)'
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = 'rgba(71,85,105,0.5)'
                e.currentTarget.style.background = 'transparent'
              }}
            >
              <Upload size={40} strokeWidth={1} />
              <div style={{ fontSize: 14 }}>클릭하여 지도 이미지 선택</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>PNG, JPG 지원</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
