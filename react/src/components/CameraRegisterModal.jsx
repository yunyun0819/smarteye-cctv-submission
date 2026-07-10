import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  X, Camera, Wifi, CheckCircle, XCircle,
  Loader, ChevronRight, ChevronLeft, AlertCircle,
} from 'lucide-react'
import { api } from '../api/Http'
import { CAMERA_TYPES, buildCameraAi, buildAiModelLabel } from '../data/cameraTypes'
import { parseRtspUrl } from '../utils/rtsp'
import ZonePointEditor from './ZonePointEditor'
import PairCameraSelect from './PairCameraSelect'

const DEFAULT_STORAGE_TIME = 30 // cc_storage_time 기본값(일) — 입력 UI는 카메라 설정 화면에서만 제공

const inputStyle = {
  width: '100%', boxSizing: 'border-box',
  background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 8,
  padding: '8px 12px', fontSize: 12, color: '#e2e8f0', outline: 'none',
  fontFamily: 'inherit',
}

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

function CameraPreview({ rtspUrl, camName, location }) {
  const [streamError, setStreamError] = useState(false)
  const streamUrl = `${BASE_URL}/api/camera/preview/stream?rtsp=${encodeURIComponent(rtspUrl)}`
  const now = new Date().toLocaleTimeString('ko-KR', { hour12: false }).slice(0, 5)

  return (
    <div style={{ marginTop: 4, borderRadius: 10, overflow: 'hidden', border: '1px solid rgba(16,185,129,0.3)' }}>
      <div style={{ position: 'relative', aspectRatio: '16/9', overflow: 'hidden', background: '#000' }}>
        {streamError ? (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 8, color: '#475569',
          }}>
            <XCircle size={24} color="#475569" />
            <span style={{ fontSize: 11 }}>영상 스트림을 불러올 수 없습니다</span>
          </div>
        ) : (
          <img
            src={streamUrl}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            alt="CCTV 실시간 스트림"
            onError={() => setStreamError(true)}
          />
        )}

        {/* 상단 오버레이 */}
        <div style={{
          position: 'absolute', top: 8, left: 8, right: 8,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          pointerEvents: 'none',
        }}>
          <span style={{
            fontSize: 10, color: '#e2e8f0', fontWeight: 600,
            background: 'rgba(0,0,0,0.55)', padding: '2px 8px', borderRadius: 4,
          }}>
            {camName || '새 카메라'}
          </span>
          {!streamError && (
            <span style={{
              fontSize: 9, color: '#10b981',
              background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.3)',
              padding: '2px 7px', borderRadius: 4,
              display: 'flex', alignItems: 'center', gap: 4,
            }}>
              <span style={{
                width: 5, height: 5, borderRadius: '50%',
                background: '#10b981', display: 'inline-block', animation: 'pulse 1.5s infinite',
              }} />
              LIVE
            </span>
          )}
        </div>

        {/* 하단 오버레이 */}
        <div style={{
          position: 'absolute', bottom: 0, left: 0, right: 0,
          padding: '4px 8px',
          background: 'linear-gradient(transparent, rgba(0,0,0,0.7))',
          pointerEvents: 'none',
        }}>
          <span style={{ fontSize: 9, color: '#64748b', fontFamily: 'monospace' }}>
            {location || '설치 위치'} · {now}
          </span>
        </div>
      </div>

      <div style={{
        padding: '6px 10px', background: 'rgba(16,185,129,0.06)',
        display: 'flex', alignItems: 'center', gap: 6,
      }}>
        <CheckCircle size={11} color="#10b981" />
        <span style={{ fontSize: 11, color: '#10b981', fontWeight: 500 }}>
          카메라 연결 확인됨 — 영상 수신 중
        </span>
      </div>
    </div>
  )
}

export default function CameraRegisterModal({ onClose, onSave, user, cameras = [] }) {
  const [step, setStep]             = useState(1)
  const [form, setForm]             = useState({
    name: '', rtspUrl: '', ip: '', port: 554, location: '', security_level: 1,
  })
  const [connStatus, setConnStatus] = useState(null) // null | 'testing' | 'ok' | 'fail'
  const [pingMs, setPingMs]         = useState(null)
  const [failReason, setFailReason] = useState('')
  const [cameraType, setCameraType] = useState(null)
  const [aiOptions, setAiOptions]   = useState({})

  // entry_log(입출차)/illegal_parking(불법주차) 부가 설정 — ca_config로 저장됨
  const [entryMode, setEntryMode]     = useState('pairing') // 'pairing' | 'single'
  const [pairCameraId, setPairCameraId] = useState('')
  const [pairDirection, setPairDirection] = useState('entrance') // 'entrance' | 'exit'
  const [entryLine, setEntryLine]     = useState([])
  const [illegalZone, setIllegalZone] = useState([])
  const [thresholdSeconds, setThresholdSeconds] = useState(300)

  // count(출입자 카운팅)/intrusion_in(무단 침입 감지) 부가 설정 — ca_config로 저장됨
  const [countLine, setCountLine]         = useState([])
  const [intrusionZone, setIntrusionZone] = useState([])
  const [intrusionThresholdSeconds, setIntrusionThresholdSeconds] = useState(5)

  // crowd(혼잡도 분석) 부가 설정 — 구역 없이 임계 비율(%) 하나만 저장
  const [crowdThresholdRatio, setCrowdThresholdRatio] = useState(60)

  // outdoor: intrusion(침입 감지)/loitering(배회 감지) 부가 설정 — intrusion_in과 동일한
  // zone+thresholdSeconds 구조를 재사용하되 별도 상태로 관리(같은 카메라에 둘 다 켤 수 있음)
  const [outdoorIntrusionZone, setOutdoorIntrusionZone] = useState([])
  const [outdoorIntrusionThresholdSeconds, setOutdoorIntrusionThresholdSeconds] = useState(10)
  const [loiteringZone, setLoiteringZone] = useState([])
  const [loiteringThresholdSeconds, setLoiteringThresholdSeconds] = useState(60)

  const isProPlus = user?.tier === 'Pro' || user?.tier === 'Enterprise'
  const isCompany = !!user?.isCompany

  const needsZoneConfig =
    (cameraType === 'parking'  && (aiOptions.entry_log || aiOptions.illegal_parking)) ||
    (cameraType === 'entrance' && (aiOptions.count || aiOptions.intrusion_in)) ||
    (cameraType === 'outdoor'  && (aiOptions.intrusion || aiOptions.loitering))
  const totalSteps = needsZoneConfig ? 3 : 2
  const stepLabels = needsZoneConfig ? ['연결 설정', 'AI 모델', '구역/가상선 설정'] : ['연결 설정', 'AI 모델']

  const handleRtspChange = (url) => {
    const { ip, port } = parseRtspUrl(url)
    setForm(p => ({ ...p, rtspUrl: url, ip, port }))
    setConnStatus(null)
    setFailReason('')
  }

  const handleTest = async () => {
    if (!form.rtspUrl.trim()) return
    setConnStatus('testing')
    setPingMs(null)
    setFailReason('')

    try {
      const start = Date.now()
      await api.post('/api/camera/preview/check', { rtspUrl: form.rtspUrl.trim() })
      setPingMs(Date.now() - start)
      setConnStatus('ok')
    } catch (err) {
      const reason = err.response?.data?.reason || 'RTSP 연결에 실패했습니다'
      setFailReason(reason)
      setConnStatus('fail')
    }
  }

  const selectedType = CAMERA_TYPES.find(t => t.id === cameraType)
  const toggleOption = (optId) =>
    setAiOptions(prev => ({ ...prev, [optId]: !prev[optId] }))

  const canGoNext = form.name.trim() && form.rtspUrl.trim() && connStatus === 'ok'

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
      name:            form.name.trim(),
      rtsp:            form.rtspUrl.trim(),
      ip:              form.ip,
      port:            form.port,
      location:        form.location.trim(),
      security_level:  isCompany ? form.security_level : null,
      u_id:            user?.email ?? null,
      u_account_type:  isCompany ? 'CORPORATE' : 'PERSONAL',
      registeredAt:    new Date().toISOString(),
      storageTime:     DEFAULT_STORAGE_TIME,
      cameraType,
      aiModel:         cameraType ? buildAiModelLabel(cameraType, aiOptions) : '—',
      cameraAi:        cameraType ? buildCameraAi(cameraType, aiOptions, buildZoneConfigs()) : [],
      status:     'ONLINE',
      persons:    0,
      plate:      null,
      alert:      false,
      color:      '#00d4ff',
    })
    onClose()
  }

  return createPortal(
    <>
      {/* 배경 오버레이 */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0,
          background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)',
          zIndex: 10000,
        }}
      />

      {/* 모달 */}
      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 520, maxHeight: 'calc(100vh - 60px)', overflowY: 'auto',
        background: '#0f1923',
        border: '1px solid #1e2d3d', borderRadius: 16,
        zIndex: 10001, padding: 28,
        display: 'flex', flexDirection: 'column', gap: 20,
      }}>

        {/* 헤더 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Camera size={16} color="#00d4ff" />
            <span style={{ fontSize: 15, fontWeight: 600, color: '#e2e8f0' }}>카메라 등록</span>
            <span style={{
              fontSize: 10, color: '#475569',
              background: '#0a1628', border: '1px solid #1e2d3d',
              borderRadius: 20, padding: '2px 10px',
            }}>
              STEP {step} / {totalSteps}
            </span>
            {isProPlus && (
              <span style={{
                fontSize: 9, padding: '2px 7px', borderRadius: 20,
                background: 'rgba(0,212,255,0.1)', border: '1px solid rgba(0,212,255,0.25)', color: '#00d4ff',
              }}>
                {user.tier}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569', padding: 4, lineHeight: 0 }}
          >
            <X size={16} />
          </button>
        </div>

        {/* 스텝 인디케이터 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {stepLabels.map((label, i) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, flex: i < stepLabels.length - 1 ? 'none' : 1 }}>
              <div style={{
                width: 22, height: 22, borderRadius: '50%', fontSize: 11, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: step > i + 1 ? '#10b981' : step === i + 1 ? '#00d4ff' : '#1e2d3d',
                color: step >= i + 1 ? '#000' : '#475569',
                flexShrink: 0,
              }}>
                {i + 1}
              </div>
              <span style={{ fontSize: 11, color: step === i + 1 ? '#e2e8f0' : '#475569' }}>{label}</span>
              {i < stepLabels.length - 1 && (
                <div style={{ flex: 1, height: 1, background: step > i + 1 ? '#10b981' : '#1e2d3d', margin: '0 4px' }} />
              )}
            </div>
          ))}
        </div>

        {/* ── STEP 1: 연결 설정 ── */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

            {/* 카메라명 */}
            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 5 }}>카메라명</div>
              <input
                value={form.name}
                onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                placeholder="예: 주차장 B동 입구 01"
                style={inputStyle}
              />
            </div>

            {/* RTSP URL */}
            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 5 }}>
                RTSP URL
                <span style={{
                  marginLeft: 6, fontSize: 9, color: '#475569',
                  background: '#0a1628', border: '1px solid #1e2d3d',
                  borderRadius: 10, padding: '1px 7px',
                }}>
                  rtsp://[아이디:비밀번호@]IP[:포트]/경로  또는  http://IP:포트/video
                </span>
              </div>
              <input
                value={form.rtspUrl}
                onChange={e => handleRtspChange(e.target.value)}
                placeholder="http://192.168.0.40:8080/video  또는  rtsp://IP:554/stream"
                style={{ ...inputStyle, fontFamily: 'var(--font-mono, monospace)', letterSpacing: 0.3 }}
                spellCheck={false}
              />
              {/* 파싱된 IP 표시 */}
              {form.ip && (
                <div style={{ marginTop: 4, fontSize: 10, color: '#475569', display: 'flex', gap: 10 }}>
                  <span>IP: <span style={{ color: '#64748b', fontFamily: 'monospace' }}>{form.ip}</span></span>
                  <span>포트: <span style={{ color: '#64748b', fontFamily: 'monospace' }}>{form.port}</span></span>
                </div>
              )}
            </div>

            {/* 설치 위치 */}
            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 5 }}>설치 위치</div>
              <input
                value={form.location}
                onChange={e => setForm(p => ({ ...p, location: e.target.value }))}
                placeholder="예: 1층 정문, B1 주차장 입구"
                style={inputStyle}
              />
            </div>

            {/* 보안 레벨 — 기업 계정만 표시 */}
            {isCompany && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                  <span style={{ fontSize: 11, color: '#64748b' }}>보안 레벨</span>
                  <span style={{
                    fontSize: 9, color: '#8b5cf6',
                    background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.2)',
                    borderRadius: 10, padding: '1px 6px',
                  }}>
                    관리자=3 · 운영자=2 · 뷰어=1
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[
                    { level: 1, label: 'Lv.1', desc: '일반',   color: '#10b981' },
                    { level: 2, label: 'Lv.2', desc: '제한',   color: '#f59e0b' },
                    { level: 3, label: 'Lv.3', desc: '고보안', color: '#ef4444' },
                  ].map(({ level, label, desc, color }) => {
                    const active = form.security_level === level
                    return (
                      <button
                        key={level}
                        onClick={() => setForm(p => ({ ...p, security_level: level }))}
                        style={{
                          flex: 1, padding: '8px 4px', borderRadius: 8, cursor: 'pointer',
                          background: active ? `${color}15` : '#0a1628',
                          border: `1px solid ${active ? color : '#1e2d3d'}`,
                          color: active ? color : '#475569',
                          fontSize: 11, fontWeight: active ? 700 : 400,
                          transition: 'all 0.15s',
                        }}
                      >
                        <div>{label}</div>
                        <div style={{ fontSize: 9, marginTop: 2 }}>{desc}</div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* 연결 테스트 버튼 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                onClick={handleTest}
                disabled={!form.rtspUrl.trim() || connStatus === 'testing'}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  background: connStatus === 'ok'
                    ? 'rgba(16,185,129,0.1)' : 'rgba(0,212,255,0.08)',
                  border: `1px solid ${connStatus === 'ok'
                    ? 'rgba(16,185,129,0.35)' : 'rgba(0,212,255,0.2)'}`,
                  borderRadius: 8, padding: '7px 14px',
                  cursor: !form.rtspUrl.trim() || connStatus === 'testing' ? 'not-allowed' : 'pointer',
                  fontSize: 12,
                  color: connStatus === 'ok' ? '#10b981' : '#00d4ff',
                  opacity: !form.rtspUrl.trim() ? 0.4 : 1,
                  transition: 'all 0.15s',
                }}
              >
                {connStatus === 'testing'
                  ? <><Loader size={12} className="spin" /> 연결 확인 중…</>
                  : <><Wifi size={12} /> RTSP 연결 테스트</>
                }
              </button>

              {connStatus === 'ok' && (
                <span style={{ fontSize: 11, color: '#10b981', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <CheckCircle size={13} /> 연결 성공 · {pingMs}ms
                </span>
              )}
            </div>

            {/* 실패 메시지 */}
            {connStatus === 'fail' && (
              <div style={{
                display: 'flex', alignItems: 'flex-start', gap: 7,
                padding: '9px 12px', borderRadius: 8,
                background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)',
              }}>
                <XCircle size={13} color="#ef4444" style={{ flexShrink: 0, marginTop: 1 }} />
                <span style={{ fontSize: 11, color: '#ef4444', lineHeight: 1.5 }}>{failReason}</span>
              </div>
            )}

            {/* 연결 성공 시 실제 RTSP 스트림 미리보기 */}
            {connStatus === 'ok' && (
              <CameraPreview
                rtspUrl={form.rtspUrl}
                camName={form.name}
                location={form.location}
              />
            )}

            {/* 안내 메시지 */}
            {connStatus !== 'ok' && form.rtspUrl.trim() && connStatus !== 'testing' && connStatus !== 'fail' && (
              <div style={{ fontSize: 11, color: '#334155', background: '#0a1628', borderRadius: 8, padding: '8px 12px' }}>
                연결 테스트 후 다음 단계로 진행할 수 있습니다.
              </div>
            )}
            {!form.rtspUrl.trim() && (
              <div style={{ fontSize: 11, color: '#334155', background: '#0a1628', borderRadius: 8, padding: '8px 12px' }}>
                <AlertCircle size={11} style={{ display: 'inline', marginRight: 5 }} />
                RTSP URL을 입력하면 연결 테스트를 진행할 수 있습니다.
              </div>
            )}
          </div>
        )}

        {/* ── STEP 2: AI 모델 ── */}
        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              카메라 유형을 선택하면 적합한 AI 분석 옵션을 고를 수 있습니다.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {CAMERA_TYPES.map(t => (
                <button
                  key={t.id}
                  onClick={() => { setCameraType(t.id); setAiOptions({}) }}
                  style={{
                    background: cameraType === t.id ? 'rgba(0,212,255,0.08)' : '#0a1628',
                    border: `1px solid ${cameraType === t.id ? 'rgba(0,212,255,0.4)' : '#1e2d3d'}`,
                    borderRadius: 10, padding: '12px 14px',
                    cursor: 'pointer', textAlign: 'left',
                    transition: 'all 0.15s',
                  }}
                >
                  <div style={{ fontSize: 22, marginBottom: 5 }}>{t.icon}</div>
                  <div style={{
                    fontSize: 12, fontWeight: 500,
                    color: cameraType === t.id ? '#00d4ff' : '#94a3b8',
                  }}>
                    {t.label}
                  </div>
                </button>
              ))}
            </div>

            {selectedType && (
              <div style={{
                background: '#0a1628', border: '1px solid #1e2d3d',
                borderRadius: 10, padding: 14,
              }}>
                <div style={{ fontSize: 11, color: '#64748b', marginBottom: 10, letterSpacing: 0.5 }}>
                  AI 분석 옵션 — 복수 선택 가능
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  {selectedType.options.map(opt => (
                    <div key={opt.id}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={!!aiOptions[opt.id]}
                          onChange={() => toggleOption(opt.id)}
                          style={{ accentColor: '#00d4ff', width: 14, height: 14, flexShrink: 0 }}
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
            )}

            {!cameraType && (
              <div style={{ fontSize: 11, color: '#334155', background: '#0a1628', borderRadius: 8, padding: '8px 12px' }}>
                카메라 유형을 선택해야 등록할 수 있습니다.
              </div>
            )}
          </div>
        )}

        {/* ── STEP 3: 입출차/불법주차 부가 설정 ── */}
        {step === 3 && needsZoneConfig && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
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
                      <PairCameraSelect cameras={cameras} value={pairCameraId} onChange={setPairCameraId} />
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
                  <ZonePointEditor rtspUrl={form.rtspUrl} points={entryLine} onChange={setEntryLine} mode="line" />
                )}
              </div>
            )}

            {aiOptions.illegal_parking && (
              <div>
                <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, marginBottom: 8 }}>불법주차 감지 — 주차구역 지정</div>
                <ZonePointEditor rtspUrl={form.rtspUrl} points={illegalZone} onChange={setIllegalZone} mode="polygon" />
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
                <ZonePointEditor rtspUrl={form.rtspUrl} points={countLine} onChange={setCountLine} mode="line" />
              </div>
            )}

            {aiOptions.intrusion_in && (
              <div>
                <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, marginBottom: 8 }}>무단 침입 감지 — 제한구역 지정</div>
                <ZonePointEditor rtspUrl={form.rtspUrl} points={intrusionZone} onChange={setIntrusionZone} mode="polygon" />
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
                <ZonePointEditor rtspUrl={form.rtspUrl} points={outdoorIntrusionZone} onChange={setOutdoorIntrusionZone} mode="polygon" />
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
                <ZonePointEditor rtspUrl={form.rtspUrl} points={loiteringZone} onChange={setLoiteringZone} mode="polygon" />
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 5 }}>판정 대기시간(초) — 구역 안에 이 시간 이상 머물면 배회로 감지(침입보다 길게 권장)</div>
                  <input value={loiteringThresholdSeconds} onChange={e => setLoiteringThresholdSeconds(e.target.value)}
                    type="number" min={1} style={{ ...inputStyle, width: 140 }} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* 하단 버튼 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
          <button
            onClick={() => step === 1 ? onClose() : setStep(step - 1)}
            style={{
              background: 'none', border: '1px solid #1e2d3d', borderRadius: 8,
              padding: '8px 16px', cursor: 'pointer', fontSize: 12, color: '#64748b',
              display: 'flex', alignItems: 'center', gap: 5,
            }}
          >
            {step === 1 ? '취소' : <><ChevronLeft size={13} /> 이전</>}
          </button>

          {step < totalSteps ? (
            <button
              onClick={() => setStep(step + 1)}
              disabled={step === 1 ? !canGoNext : !cameraType}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                background: (step === 1 ? canGoNext : cameraType) ? 'rgba(0,212,255,0.12)' : 'rgba(0,212,255,0.04)',
                border: `1px solid ${(step === 1 ? canGoNext : cameraType) ? 'rgba(0,212,255,0.4)' : 'rgba(0,212,255,0.1)'}`,
                borderRadius: 8, padding: '8px 18px',
                cursor: (step === 1 ? canGoNext : cameraType) ? 'pointer' : 'not-allowed',
                fontSize: 12, color: (step === 1 ? canGoNext : cameraType) ? '#00d4ff' : '#334155',
                transition: 'all 0.15s',
              }}
            >
              다음 <ChevronRight size={13} />
            </button>
          ) : (
            <button
              onClick={handleSave}
              disabled={!cameraType}
              style={{
                background: cameraType ? 'rgba(16,185,129,0.12)' : 'rgba(16,185,129,0.04)',
                border: `1px solid ${cameraType ? 'rgba(16,185,129,0.4)' : 'rgba(16,185,129,0.1)'}`,
                borderRadius: 8, padding: '8px 20px',
                cursor: cameraType ? 'pointer' : 'not-allowed',
                fontSize: 12, color: cameraType ? '#10b981' : '#334155',
                transition: 'all 0.15s',
              }}
            >
              카메라 등록
            </button>
          )}
        </div>
      </div>
    </>,
    document.body
  )
}
