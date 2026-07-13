import { useState, useEffect } from 'react'
import {
  Settings as SettingsIcon, Camera, Bell, Users,
  Save, Plus, Trash2, Edit3,
  Shield, X, Brain,
} from 'lucide-react'
import { cameraApi, userApi } from '../api'
import CameraRegisterModal from '../components/CameraRegisterModal'
import ZonePointEditor from '../components/ZonePointEditor'
import PairCameraSelect from '../components/PairCameraSelect'
import NotificationAlertSettings, { Toggle } from '../components/NotificationAlertSettings'
import { CAMERA_TYPES, buildCameraAi, buildAiModelLabel, restoreAiOptions, restoreZoneConfigs } from '../data/cameraTypes'

const inputStyle = {
  width: '100%', boxSizing: 'border-box',
  background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 8,
  padding: '7px 12px', fontSize: 12, color: '#e2e8f0', outline: 'none', fontFamily: 'inherit',
}

// ── 카메라 수정 모달 ───────────────────────────────────────────
function CameraEditModal({ camera, onClose, onSave, user, cameras = [] }) {
  const isProPlus = user?.tier === 'Pro' || user?.tier === 'Enterprise'

  // 기존 aiModel 문자열에서 초기 체크 상태를 복원
  const initAiOptions = (typeId) => {
    const typeObj = CAMERA_TYPES.find(t => t.id === typeId)
    if (!typeObj) return {}
    // camera.cameraAi(camera_ai row 배열)가 있으면 그걸로 정확히 복원하고, 없으면(구 데이터)
    // aiModel 표시 문자열에서 라벨을 역매칭하는 방식으로 폴백한다.
    if (Array.isArray(camera.cameraAi) && camera.cameraAi.length > 0) {
      return restoreAiOptions(typeId, camera.cameraAi)
    }
    if (!camera.aiModel) return {}
    const existingLabels = camera.aiModel.split(' · ').map(s => s.trim())
    return Object.fromEntries(
      typeObj.options.map(o => [o.id, existingLabels.includes(o.label)])
    )
  }

  const [form, setForm] = useState({
    name:           camera.name,
    rtsp:           camera.rtsp,
    location:       camera.location,
    security_level: camera.security_level || 1,
  })
  const [selectedType, setSelectedType] = useState(camera.cameraType || null)
  const [aiOptions, setAiOptions]       = useState(() => initAiOptions(camera.cameraType))

  // 기존 ca_config(가상선/폴리곤/임계시간 등) 복원 — 옵션 id별로 저장돼 있음
  const initialZoneConfigs = restoreZoneConfigs(camera.cameraType, camera.cameraAi)
  const [entryMode, setEntryMode]         = useState(initialZoneConfigs.entry_log?.mode || 'pairing')
  const [pairCameraId, setPairCameraId]   = useState(initialZoneConfigs.entry_log?.pairCameraId ?? '')
  const [pairDirection, setPairDirection] = useState(initialZoneConfigs.entry_log?.direction || 'entrance')
  const [entryLine, setEntryLine]         = useState(initialZoneConfigs.entry_log?.line || [])
  const [illegalZone, setIllegalZone]     = useState(initialZoneConfigs.illegal_parking?.zone || [])
  const [thresholdSeconds, setThresholdSeconds] = useState(initialZoneConfigs.illegal_parking?.thresholdSeconds ?? 300)
  const [countLine, setCountLine]         = useState(initialZoneConfigs.count?.line || [])
  const [intrusionZone, setIntrusionZone] = useState(initialZoneConfigs.intrusion_in?.zone || [])
  const [intrusionThresholdSeconds, setIntrusionThresholdSeconds] = useState(initialZoneConfigs.intrusion_in?.thresholdSeconds ?? 5)

  // crowd(혼잡도 분석) 부가 설정 — 구역 없이 임계 비율(%) 하나만 저장
  const [crowdThresholdRatio, setCrowdThresholdRatio] = useState(initialZoneConfigs.crowd?.thresholdRatio ?? 60)

  // outdoor: intrusion(침입 감지)/loitering(배회 감지) 부가 설정
  const [outdoorIntrusionZone, setOutdoorIntrusionZone] = useState(initialZoneConfigs.intrusion?.zone || [])
  const [outdoorIntrusionThresholdSeconds, setOutdoorIntrusionThresholdSeconds] = useState(initialZoneConfigs.intrusion?.thresholdSeconds ?? 10)
  const [loiteringZone, setLoiteringZone] = useState(initialZoneConfigs.loitering?.zone || [])
  const [loiteringThresholdSeconds, setLoiteringThresholdSeconds] = useState(initialZoneConfigs.loitering?.thresholdSeconds ?? 60)

  const currentTypeObj = CAMERA_TYPES.find(t => t.id === selectedType)
  const needsZoneConfig =
    (selectedType === 'parking'  && (aiOptions.entry_log || aiOptions.illegal_parking)) ||
    (selectedType === 'entrance' && (aiOptions.count || aiOptions.intrusion_in)) ||
    (selectedType === 'outdoor'  && (aiOptions.intrusion || aiOptions.loitering))

  const handleTypeSelect = (typeId) => {
    setSelectedType(typeId)
    setAiOptions(initAiOptions(typeId))
  }

  const toggleAiOption = (optId) =>
    setAiOptions(prev => ({ ...prev, [optId]: !prev[optId] }))

  const buildAiModel = () => {
    if (!currentTypeObj) return '—'
    const labels = currentTypeObj.options
      .filter(o => aiOptions[o.id])
      .map(o => o.label)
    return labels.length > 0 ? labels.join(' · ') : currentTypeObj.label
  }

  const buildZoneConfigs = () => {
    const configs = {}
    if (aiOptions.entry_log) {
      configs.entry_log = entryMode === 'pairing'
        ? { mode: 'pairing', pairCameraId: pairCameraId ? Number(pairCameraId) : null, direction: pairDirection }
        : { mode: 'single', line: entryLine }
    }
    if (aiOptions.illegal_parking) {
      configs.illegal_parking = { zone: illegalZone, thresholdSeconds: Number(thresholdSeconds) || 300 }
    }
    if (aiOptions.count) {
      configs.count = { line: countLine }
    }
    if (aiOptions.intrusion_in) {
      configs.intrusion_in = { zone: intrusionZone, thresholdSeconds: Number(intrusionThresholdSeconds) || 5 }
    }
    if (aiOptions.crowd) {
      configs.crowd = { thresholdRatio: Number(crowdThresholdRatio) || 60 }
    }
    if (aiOptions.intrusion) {
      configs.intrusion = { zone: outdoorIntrusionZone, thresholdSeconds: Number(outdoorIntrusionThresholdSeconds) || 10 }
    }
    if (aiOptions.loitering) {
      configs.loitering = { zone: loiteringZone, thresholdSeconds: Number(loiteringThresholdSeconds) || 60 }
    }
    return configs
  }

  const handleSave = () => {
    onSave({
      ...camera, ...form,
      cameraType: selectedType,
      aiModel:    buildAiModel(),
      cameraAi:   selectedType ? buildCameraAi(selectedType, aiOptions, buildZoneConfigs()) : [],
    })
    onClose()
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#0f1923', border: '1px solid #1e2d3d', borderRadius: 16, padding: 24, width: '100%', maxWidth: 500, maxHeight: 'calc(100vh - 60px)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 }}>

        {/* 헤더 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Edit3 size={15} color="#00d4ff" />
            <span style={{ fontSize: 14, fontWeight: 600, color: '#e2e8f0' }}>카메라 정보 수정</span>
          </div>
          <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569', padding: 4, lineHeight: 0 }} onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {/* ── 섹션: 기본 정보 ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 10, color: '#00d4ff', letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 700 }}>기본 정보</div>

          {[
            { label: '카메라명',   key: 'name', placeholder: '정문 입구 01' },
            { label: 'RTSP 주소', key: 'rtsp', placeholder: 'rtsp://192.168.1.101:554/stream' },
          ].map(f => (
            <div key={f.key}>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>{f.label}</div>
              <input style={inputStyle} value={form[f.key]} placeholder={f.placeholder}
                onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))} />
            </div>
          ))}

          {/* 설치 위치 */}
          <div>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>설치 위치</div>
            <input style={inputStyle} value={form.location || ''} placeholder="예: 1층 정문, B1 주차장 입구"
              onChange={e => setForm(p => ({ ...p, location: e.target.value }))} />
          </div>

          {/* 보안 레벨 */}
          {user?.isCompany && (
            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 8 }}>보안 레벨</div>
              <div style={{ display: 'flex', gap: 6 }}>
                {[
                  { level: 1, label: 'Lv.1 일반',   color: '#10b981' },
                  { level: 2, label: 'Lv.2 제한',   color: '#f59e0b' },
                  { level: 3, label: 'Lv.3 고보안', color: '#ef4444' },
                ].map(({ level, label, color }) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setForm(p => ({ ...p, security_level: level }))}
                    style={{
                      flex: 1, padding: '7px 4px', borderRadius: 8, cursor: 'pointer',
                      fontSize: 11, fontWeight: form.security_level === level ? 700 : 400,
                      background: form.security_level === level ? `${color}15` : '#0a1628',
                      border: `1px solid ${form.security_level === level ? color : '#1e2d3d'}`,
                      color: form.security_level === level ? color : '#475569',
                      transition: 'all 0.15s',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* ── 섹션: AI 모델 설정 ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 10, color: '#8b5cf6', letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 700 }}>AI 모델 설정</div>

          {/* 1단계: 카메라 용도(유형) 선택 */}
          <div>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 8 }}>카메라 용도 선택</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {CAMERA_TYPES.map(t => {
                const active = selectedType === t.id
                return (
                  <button
                    key={t.id}
                    onClick={() => handleTypeSelect(t.id)}
                    style={{
                      background: active ? 'rgba(139,92,246,0.1)' : '#0a1628',
                      border: `1px solid ${active ? 'rgba(139,92,246,0.45)' : '#1e2d3d'}`,
                      borderRadius: 10, padding: '10px 12px',
                      cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s',
                    }}
                  >
                    <div style={{ fontSize: 20, marginBottom: 4 }}>{t.icon}</div>
                    <div style={{ fontSize: 12, fontWeight: 500, color: active ? '#a78bfa' : '#64748b' }}>
                      {t.label}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 2단계: 선택된 용도의 AI 옵션 */}
          {currentTypeObj ? (
            <div style={{ background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 10, padding: 14 }}>
              <div style={{ fontSize: 11, color: '#475569', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 14 }}>{currentTypeObj.icon}</span>
                <span style={{ color: '#a78bfa', fontWeight: 600 }}>{currentTypeObj.label}</span>
                <span style={{ color: '#334155' }}>— AI 옵션 선택 (복수 가능)</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {currentTypeObj.options.map(opt => (
                  <div key={opt.id}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={!!aiOptions[opt.id]}
                        onChange={() => toggleAiOption(opt.id)}
                        style={{ accentColor: '#8b5cf6', width: 14, height: 14, flexShrink: 0 }}
                      />
                      <span style={{ fontSize: 12, color: aiOptions[opt.id] ? '#e2e8f0' : '#64748b' }}>
                        {opt.label}
                      </span>
                    </label>
                    {opt.id === 'crowd' && aiOptions.crowd && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0 0 24px' }}>
                        <input
                          type="number" min={10} max={100}
                          value={crowdThresholdRatio}
                          onChange={e => setCrowdThresholdRatio(e.target.value)}
                          style={{ ...inputStyle, width: 80 }}
                        />
                        <span style={{ fontSize: 11, color: '#64748b' }}>% 이상이면 혼잡 알림</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 11, color: '#334155', background: '#0a1628', borderRadius: 8, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Brain size={12} color="#334155" />
              카메라 용도를 먼저 선택하면 해당 용도에 맞는 AI 모델을 고를 수 있습니다.
            </div>
          )}

          {/* 적용 예정 모델 미리보기 */}
          {currentTypeObj && (
            <div style={{ background: 'rgba(139,92,246,0.05)', border: '1px solid rgba(139,92,246,0.18)', borderRadius: 8, padding: '8px 12px', display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
              <Brain size={11} color="#8b5cf6" style={{ flexShrink: 0 }} />
              {currentTypeObj.options.filter(o => aiOptions[o.id]).length > 0
                ? currentTypeObj.options.filter(o => aiOptions[o.id]).map(o => (
                    <span key={o.id} style={{ fontSize: 10, padding: '1px 7px', borderRadius: 10, background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)', color: '#a78bfa' }}>
                      {o.label}
                    </span>
                  ))
                : <span style={{ fontSize: 11, color: '#334155' }}>옵션을 선택하면 여기에 표시됩니다</span>
              }
            </div>
          )}
        </div>

        {/* ── 섹션: 구역/가상선 설정 ── */}
        {needsZoneConfig && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ fontSize: 10, color: '#00d4ff', letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 700 }}>구역 / 가상선 설정</div>

            {aiOptions.entry_log && (
              <div>
                <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, marginBottom: 8 }}>입출차 자동기록 — 방향 판정 방식</div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                  {[['pairing', '카메라 2대 페어링'], ['single', '단일 카메라 + 가상선']].map(([v, l]) => (
                    <button key={v} type="button" onClick={() => setEntryMode(v)}
                      style={{
                        flex: 1, padding: '8px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 11,
                        background: entryMode === v ? 'rgba(0,212,255,0.1)' : '#0a1628',
                        border: `1px solid ${entryMode === v ? 'rgba(0,212,255,0.4)' : '#1e2d3d'}`,
                        color: entryMode === v ? '#00d4ff' : '#64748b',
                      }}
                    >
                      {l}
                    </button>
                  ))}
                </div>

                {entryMode === 'pairing' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#64748b', marginBottom: 5 }}>짝 카메라 — 화면으로 확인 후 선택</div>
                      <PairCameraSelect cameras={cameras} value={pairCameraId} onChange={setPairCameraId} excludeId={camera.id} />
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: '#64748b', marginBottom: 5 }}>이 카메라의 역할</div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {[['entrance', '입차용'], ['exit', '출차용']].map(([v, l]) => (
                          <button key={v} type="button" onClick={() => setPairDirection(v)}
                            style={{
                              flex: 1, padding: '8px 4px', borderRadius: 8, cursor: 'pointer', fontSize: 11,
                              background: pairDirection === v ? 'rgba(16,185,129,0.1)' : '#0a1628',
                              border: `1px solid ${pairDirection === v ? 'rgba(16,185,129,0.4)' : '#1e2d3d'}`,
                              color: pairDirection === v ? '#10b981' : '#64748b',
                            }}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <ZonePointEditor rtspUrl={camera.rtsp} points={entryLine} onChange={setEntryLine} mode="line" />
                )}
              </div>
            )}

            {aiOptions.illegal_parking && (
              <div>
                <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, marginBottom: 8 }}>불법주차 감지 — 주차구역 지정</div>
                <ZonePointEditor rtspUrl={camera.rtsp} points={illegalZone} onChange={setIllegalZone} mode="polygon" />
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 5 }}>판정 대기시간(초) — 구역 밖에서 이 시간 이상 정차 시 감지</div>
                  <input value={thresholdSeconds} onChange={e => setThresholdSeconds(e.target.value)}
                    type="number" min={10} style={{ ...inputStyle, width: 140 }} />
                </div>
              </div>
            )}

            {aiOptions.count && (
              <div>
                <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, marginBottom: 8 }}>출입자 카운팅 — 가상선 지정</div>
                <ZonePointEditor rtspUrl={camera.rtsp} points={countLine} onChange={setCountLine} mode="line" />
              </div>
            )}

            {aiOptions.intrusion_in && (
              <div>
                <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, marginBottom: 8 }}>무단 침입 감지 — 제한구역 지정</div>
                <ZonePointEditor rtspUrl={camera.rtsp} points={intrusionZone} onChange={setIntrusionZone} mode="polygon" />
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 5 }}>판정 대기시간(초) — 제한구역 안에 이 시간 이상 머물면 감지</div>
                  <input value={intrusionThresholdSeconds} onChange={e => setIntrusionThresholdSeconds(e.target.value)}
                    type="number" min={1} style={{ ...inputStyle, width: 140 }} />
                </div>
              </div>
            )}

            {aiOptions.intrusion && (
              <div>
                <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, marginBottom: 8 }}>침입 감지 — 경계구역 지정</div>
                <ZonePointEditor rtspUrl={camera.rtsp} points={outdoorIntrusionZone} onChange={setOutdoorIntrusionZone} mode="polygon" />
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 5 }}>판정 대기시간(초) — 경계구역 안에 이 시간 이상 머물면 감지</div>
                  <input value={outdoorIntrusionThresholdSeconds} onChange={e => setOutdoorIntrusionThresholdSeconds(e.target.value)}
                    type="number" min={1} style={{ ...inputStyle, width: 140 }} />
                </div>
              </div>
            )}

            {aiOptions.loitering && (
              <div>
                <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, marginBottom: 8 }}>배회 감지 — 경계구역 지정 (침입 감지와 같은 구역을 다른 대기시간으로 재사용 가능)</div>
                <ZonePointEditor rtspUrl={camera.rtsp} points={loiteringZone} onChange={setLoiteringZone} mode="polygon" />
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 5 }}>판정 대기시간(초) — 구역 안에 이 시간 이상 머물면 배회로 감지(침입보다 길게 권장)</div>
                  <input value={loiteringThresholdSeconds} onChange={e => setLoiteringThresholdSeconds(e.target.value)}
                    type="number" min={1} style={{ ...inputStyle, width: 140 }} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* 버튼 */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
          <button style={{ background: 'transparent', border: '1px solid #1e2d3d', borderRadius: 8, padding: '7px 16px', cursor: 'pointer', fontSize: 12, color: '#475569' }} onClick={onClose}>취소</button>
          <button style={{ background: 'rgba(0,212,255,0.1)', border: '1px solid rgba(0,212,255,0.3)', borderRadius: 8, padding: '7px 18px', cursor: 'pointer', fontSize: 12, color: '#00d4ff', display: 'flex', alignItems: 'center', gap: 6 }} onClick={handleSave}>
            <Save size={12} /> 저장
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Settings({ user, initialTab, alertTabSignal }) {
  const [tab, setTab] = useState(initialTab || 'camera')
  const [cameras, setCameras] = useState([])
  const [users, setUsers] = useState([])
  const [editingUserRole, setEditingUserRole] = useState(null)

  const isCompanyAdmin = user?.role === '관리자' && user?.isCompany

  const [showRegisterModal, setShowRegisterModal] = useState(false)
  const [editingCamera, setEditingCamera] = useState(null)
  const [camToggles, setCamToggles] = useState({})

  useEffect(() => {
    cameraApi.getAll().then(data => {
      setCameras(data)
      setCamToggles(Object.fromEntries(data.map(c => [c.id, c.status === 'ONLINE'])))
    })
    userApi.getAll().then(setUsers)
  }, [])

  // Settings 페이지가 이미 마운트된 상태에서 알림 모달의 "알림 설정" 버튼으로 다시 진입할 때도
  // (Pro/Enterprise는 사이드바에 알림 설정 단독 메뉴가 없어 이 탭으로 진입함) 탭이 전환되도록,
  // 값 자체가 아니라 App.jsx가 클릭할 때마다 새로 발급하는 신호(nonce)에 반응한다
  useEffect(() => {
    if (alertTabSignal) setTab('alert')
  }, [alertTabSignal])

  const handleCameraRegister = (data) => {
    cameraApi.add(data).then(newCam => {
      setCameras(prev => [...prev, newCam])
      setCamToggles(prev => ({ ...prev, [newCam.id]: newCam.status === 'ONLINE' }))
    })
  }

  // 활성 토글 — 화면 상태를 먼저 바꾸고 서버(c_status)에 반영, 실패 시 원복
  const handleCameraToggle = (camId, active) => {
    setCamToggles(prev => ({ ...prev, [camId]: active }))
    cameraApi.setStatus(camId, active)
      .then(() => {
        setCameras(prev => prev.map(c => c.id === camId ? { ...c, status: active ? 'ONLINE' : 'OFFLINE' } : c))
      })
      .catch(() => {
        setCamToggles(prev => ({ ...prev, [camId]: !active }))
      })
  }

  const handleCameraEdit = (updatedCam) => {
    cameraApi.update(updatedCam.id, updatedCam).then(saved => {
      setCameras(prev => prev.map(c => c.id === saved.id ? saved : c))
    })
  }

  const tabs = [
    { key: 'camera', label: '카메라 설정', Icon: Camera },
    { key: 'alert',  label: '알림 설정',   Icon: Bell   },
    { key: 'user',   label: '사용자 관리',  Icon: Users  },
  ]

  return (
    <div className="content">
      {showRegisterModal && (
        <CameraRegisterModal
          user={user}
          cameras={cameras}
          onClose={() => setShowRegisterModal(false)}
          onSave={handleCameraRegister}
        />
      )}
      {editingCamera && (
        <CameraEditModal
          camera={editingCamera}
          user={user}
          cameras={cameras}
          onClose={() => setEditingCamera(null)}
          onSave={handleCameraEdit}
        />
      )}
      <div style={{ display: 'flex', gap: 14, flex: 1, minHeight: 0 }}>
        {/* 탭 사이드 */}
        <div style={{ width: 200, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {tabs.map(t => (
            <button key={t.key}
              className={`nav-item ${tab === t.key ? 'active' : ''}`}
              style={{ justifyContent: 'flex-start', borderRadius: 10 }}
              onClick={() => setTab(t.key)}>
              <t.Icon size={15} />
              <span>{t.label}</span>
              {tab === t.key && <div className="nav-indicator" />}
            </button>
          ))}
        </div>

        {/* 콘텐츠 */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          {tab === 'camera' && (
            <section className="cam-section">
              <div className="section-header">
                <div className="section-title"><Camera size={14} color="#00d4ff" /><span>카메라 설정</span></div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="section-badge">{cameras.filter(c => camToggles[c.id]).length}/{cameras.length} 활성</span>
                  <button className="add-btn" onClick={() => setShowRegisterModal(true)}>
                    <Plus size={12} /> 카메라 추가
                  </button>
                </div>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="vehicle-table">
                  <thead>
                    <tr>
                      <th>카메라명</th><th>RTSP</th><th>위치</th>
                      <th>AI 모델</th><th>활성화</th><th>수정</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cameras.map(cam => {
                      const aiLabel = cam.cameraType
                        ? buildAiModelLabel(cam.cameraType, restoreAiOptions(cam.cameraType, cam.cameraAi))
                        : '—'
                      return (
                      <tr key={cam.id}>
                        <td style={{ color: '#e2e8f0', fontWeight: 500, fontSize: 12, whiteSpace: 'nowrap' }}>{cam.name}</td>
                        <td className="mono" style={{ fontSize: 11, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={cam.rtsp}>{cam.rtsp || '—'}</td>
                        <td style={{ color: '#64748b', fontSize: 11 }}>{cam.location || '—'}</td>
                        <td style={{ maxWidth: 200 }}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                            {aiLabel && aiLabel !== '—'
                              ? aiLabel.split(' · ').map((m, i) => (
                                  <span key={i} style={{ fontSize: 9, padding: '1px 6px', borderRadius: 10, background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.2)', color: '#8b5cf6', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 3 }}>
                                    <Brain size={7} /> {m}
                                  </span>
                                ))
                              : <span style={{ color: '#334155', fontSize: 11 }}>—</span>
                            }
                          </div>
                        </td>
                        <td>
                          <Toggle value={camToggles[cam.id] ?? false}
                            onChange={v => handleCameraToggle(cam.id, v)} />
                        </td>
                        <td>
                          <button className="cam-btn" style={{ width: 28, height: 28 }} onClick={() => setEditingCamera(cam)} title="카메라 수정">
                            <Edit3 size={11} />
                          </button>
                        </td>
                      </tr>
                    )})}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === 'alert' && <NotificationAlertSettings user={user} />}

          {tab === 'user' && (
            <section className="cam-section">
              <div className="section-header">
                <div className="section-title"><Users size={14} color="#8b5cf6" /><span>사용자 관리</span></div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {isCompanyAdmin && (
                    <span style={{ fontSize: 10, color: '#10b981', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Shield size={10} /> 역할 변경 가능
                    </span>
                  )}
                  <button className="add-btn"><Plus size={12} /> 사용자 추가</button>
                </div>
              </div>
              <table className="vehicle-table">
                <thead>
                  <tr><th>이름</th><th>이메일</th><th>역할</th><th>마지막 로그인</th><th>상태</th><th>관리</th></tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id}>
                      <td style={{ color: '#e2e8f0', fontWeight: 500, fontSize: 12 }}>{u.name}</td>
                      <td style={{ color: '#94a3b8', fontSize: 11 }}>{u.email}</td>
                      <td>
                        {isCompanyAdmin && editingUserRole === u.id ? (
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            {['관리자', '운영자', '뷰어'].map(r => (
                              <button key={r}
                                style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, cursor: 'pointer', border: '1px solid', borderColor: u.role === r ? (r === '관리자' ? 'rgba(139,92,246,0.4)' : 'rgba(0,212,255,0.3)') : 'rgba(255,255,255,0.1)', background: u.role === r ? (r === '관리자' ? 'rgba(139,92,246,0.15)' : 'rgba(0,212,255,0.1)') : 'transparent', color: u.role === r ? (r === '관리자' ? '#8b5cf6' : '#00d4ff') : '#475569' }}
                                onClick={() => { setUsers(prev => prev.map(x => x.id === u.id ? { ...x, role: r } : x)); setEditingUserRole(null) }}>
                                {r}
                              </button>
                            ))}
                            <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#334155', padding: '0 4px', fontSize: 12 }} onClick={() => setEditingUserRole(null)}>✕</button>
                          </div>
                        ) : (
                          <span className="det-badge"
                            style={{ background: u.role === '관리자' ? 'rgba(139,92,246,0.15)' : 'rgba(0,212,255,0.1)', border: u.role === '관리자' ? '1px solid rgba(139,92,246,0.3)' : '1px solid rgba(0,212,255,0.2)', color: u.role === '관리자' ? '#8b5cf6' : '#00d4ff', cursor: isCompanyAdmin ? 'pointer' : 'default' }}
                            onClick={() => isCompanyAdmin && setEditingUserRole(u.id)}
                            title={isCompanyAdmin ? '클릭하여 역할 변경' : undefined}>
                            <Shield size={9} /> {u.role}
                          </span>
                        )}
                      </td>
                      <td className="mono" style={{ fontSize: 10 }}>{u.lastLogin}</td>
                      <td>
                        <span style={{ fontSize: 10, display: 'flex', alignItems: 'center', gap: 4,
                          color: u.status === 'online' ? '#10b981' : '#475569' }}>
                          <div style={{ width: 6, height: 6, borderRadius: '50%', background: u.status === 'online' ? '#10b981' : '#475569' }} />
                          {u.status === 'online' ? '온라인' : '오프라인'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="cam-btn" style={{ width: 26, height: 26 }}><Edit3 size={11} /></button>
                          <button className="del-btn" style={{ padding: '3px 8px' }}><Trash2 size={11} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

        </div>
      </div>
    </div>
  )
}
