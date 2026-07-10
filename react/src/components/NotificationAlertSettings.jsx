import { useState, useEffect } from 'react'
import { Bell, Send, Moon, AlertTriangle, ToggleLeft, ToggleRight, Save, X } from 'lucide-react'
import { notificationApi } from '../api'

const RISK_LEVELS = [
  { id: 'red',    label: '위험(RED)',    color: '#ef4444' },
  { id: 'orange', label: '경고(ORANGE)', color: '#f97316' },
  { id: 'yellow', label: '주의(YELLOW)', color: '#f59e0b' },
  { id: 'green',  label: '정상(GREEN)',  color: '#10b981' },
]

const DEFAULT_RISK_CHANNELS = {
  red:    { web: true,  email: true,  sms: true,  push: true },
  orange: { web: true,  email: true,  sms: false, push: true },
  yellow: { web: true,  email: false, sms: false, push: false },
  green:  { web: false, email: false, sms: false, push: false },
}

// 위험도×채널 조합을 백엔드 notification_settings 테이블의 알림 타입 키로 변환
const riskChannelType = (riskId, channelId) => `RISK_${riskId.toUpperCase()}_${channelId.toUpperCase()}`

// 감지 유형별 알림 — 백엔드(EventDetectionBridgeService)에 실제로 매핑되어 있는 감지 타입만 나열.
// AI 모델이 추가되면 이 배열에 그룹/항목만 추가하면 됨 (UI·저장 로직은 그대로 재사용).
const EVENT_ALERT_GROUPS = [
  {
    id: 'safety',
    label: '안전 / 응급',
    items: [
      { id: 'fall',          label: '낙상 감지',     desc: '낙상 상황이 감지되면 즉시 알림을 보냅니다',             type: 'FALL_DETECTED' },
      { id: 'seizure',       label: '발작 감지',     desc: '발작(경련) 의심 상황 감지 시 알림을 보냅니다',          type: 'SEIZURE_DETECTED' },
      { id: 'prolongedFall', label: '장시간 낙상',   desc: '낙상 후 1분 이상 움직임이 없으면 알림을 보냅니다',      type: 'PROLONGED_FALL' },
      { id: 'unconscious',   label: '의식불명 의심', desc: '무동작이 지속되어 의식불명이 의심되면 알림을 보냅니다', type: 'UNCONSCIOUS_SUSPECTED' },
    ],
  },
  {
    id: 'security',
    label: '보안',
    items: [
      { id: 'intrusion',       label: '침입 감지',     desc: '무단 침입이 감지되면 알림을 보냅니다',           type: 'INTRUSION_DETECTED' },
      { id: 'blacklistPerson', label: '블랙리스트 인물', desc: '블랙리스트에 등록된 인물이 감지되면 즉시 알림', type: 'BLACKLIST_PERSON_ALERT' },
    ],
  },
  {
    id: 'fire',
    label: '화재',
    items: [
      { id: 'fire', label: '화재 감지', desc: '화재가 감지되면 알림을 보냅니다', type: 'FIRE_DETECTED' },
    ],
  },
  {
    id: 'vehicle',
    label: '차량',
    items: [
      { id: 'vehicle',   label: '차량 감지',       desc: '차량 입출차 시 알림을 보냅니다',    type: 'VEHICLE_DETECTED' },
      { id: 'blacklist', label: '블랙리스트 차량', desc: '등록된 번호판 감지 시 즉시 알림', type: 'BLACKLIST_ALERT' },
    ],
  },
  {
    id: 'general',
    label: '일반',
    items: [
      {
        id: 'severityAlert', label: '이벤트 심각도 알림',
        desc: '위 감지 유형에 해당하지 않는 이벤트도 심각도(주의/경고/위험)가 있으면 알림을 보냅니다',
        type: 'SEVERITY_ALERT',
      },
    ],
  },
]

const ALL_EVENT_ITEMS = EVENT_ALERT_GROUPS.flatMap(g => g.items)

const NIGHT_MODE_TYPE = 'NIGHT_MODE'

// AI 신뢰도 임계값 - 백엔드 notification_settings에 값이 타입 키로 인코딩되어 저장됨 (예: AI_CONF_THRESHOLD_80)
// 기본 50 = 백엔드의 기본 신뢰도 필터(0.5)와 동일
const CONF_THRESHOLD_PREFIX = 'AI_CONF_THRESHOLD_'
const CONF_THRESHOLD_DEFAULT = 50

const NOTIFY_CHANNELS = [
  { id: 'web',   label: '웹 알림' },
  { id: 'email', label: '이메일' },
  { id: 'sms',   label: '문자(SMS)' },
  { id: 'push',  label: '모바일 Push' },
]

export function Toggle({ value, onChange }) {
  return (
    <button onClick={() => onChange(!value)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
      {value
        ? <ToggleRight size={28} color="#10b981" />
        : <ToggleLeft  size={28} color="#334155" />
      }
    </button>
  )
}

function SettingRow({ label, desc, children }) {
  return (
    <div className="setting-row">
      <div>
        <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 500 }}>{label}</div>
        {desc && <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>{desc}</div>}
      </div>
      <div>{children}</div>
    </div>
  )
}

// ── 테스트 알림 발송 모달 ──────────────────────────────────────
function TestNotifyModal({ onClose }) {
  const [selected, setSelected] = useState(() => Object.fromEntries(ALL_EVENT_ITEMS.map(i => [i.id, false])))
  const [selectedChannels, setSelectedChannels] = useState({ web: true, email: false, sms: false, push: false })
  const [status, setStatus] = useState('idle') // idle | sending | done | error
  const [sentCount, setSentCount] = useState(0)

  const toggle = (id) => setSelected(p => ({ ...p, [id]: !p[id] }))
  const toggleChannel = (id) => setSelectedChannels(p => ({ ...p, [id]: !p[id] }))
  const selectedCount = Object.values(selected).filter(Boolean).length
  const channelCount = Object.values(selectedChannels).filter(Boolean).length

  const handleSend = () => {
    const items = ALL_EVENT_ITEMS
      .filter(i => selected[i.id])
      .map(i => ({ type: i.type, label: i.label }))
    const channels = NOTIFY_CHANNELS
      .filter(c => selectedChannels[c.id])
      .map(c => c.label)
    if (items.length === 0) return

    setStatus('sending')
    notificationApi.sendTest(items, channels)
      .then(() => { setSentCount(items.length); setStatus('done') })
      .catch(() => setStatus('error'))
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#0f1923', border: '1px solid #1e2d3d', borderRadius: 16, padding: 24, width: '100%', maxWidth: 420, maxHeight: 'calc(100vh - 60px)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Send size={15} color="#00d4ff" />
            <span style={{ fontSize: 14, fontWeight: 600, color: '#e2e8f0' }}>테스트 알림 보내기</span>
          </div>
          <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569', padding: 4, lineHeight: 0 }} onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 10, color: '#334155', fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase' }}>발송 채널</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            {NOTIFY_CHANNELS.map(c => (
              <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={!!selectedChannels[c.id]}
                  onChange={() => toggleChannel(c.id)}
                  style={{ accentColor: '#00d4ff', width: 14, height: 14, flexShrink: 0 }}
                />
                <span style={{ fontSize: 12, color: selectedChannels[c.id] ? '#e2e8f0' : '#64748b' }}>
                  {c.label}
                </span>
              </label>
            ))}
          </div>
          <div style={{ fontSize: 10, color: '#475569' }}>
            현재는 웹 알림만 실제로 전송됩니다. 이메일·SMS·Push는 발송 연동 전이라 선택 내역만 알림 메시지에 기록됩니다.
          </div>
        </div>

        <div style={{ fontSize: 11, color: '#64748b' }}>
          선택한 감지 유형으로 실제 알림을 즉시 발송합니다. 발송 후 알림 아이콘에서 도착 여부를 확인하세요.
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {EVENT_ALERT_GROUPS.map(group => (
            <div key={group.id}>
              <div style={{ fontSize: 10, color: '#334155', fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 }}>
                {group.label}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {group.items.map(item => (
                  <label key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={!!selected[item.id]}
                      onChange={() => toggle(item.id)}
                      style={{ accentColor: '#00d4ff', width: 14, height: 14, flexShrink: 0 }}
                    />
                    <span style={{ fontSize: 12, color: selected[item.id] ? '#e2e8f0' : '#64748b' }}>
                      {item.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>

        {status === 'done' && (
          <div style={{ fontSize: 11, color: '#10b981', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)', borderRadius: 8, padding: '8px 10px' }}>
            {sentCount}건 전송 완료 — 알림 아이콘을 확인하세요.
          </div>
        )}
        {status === 'error' && (
          <div style={{ fontSize: 11, color: '#ef4444', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8, padding: '8px 10px' }}>
            전송 실패 — 서버 연결을 확인하세요.
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button style={{ background: 'transparent', border: '1px solid #1e2d3d', borderRadius: 8, padding: '7px 16px', cursor: 'pointer', fontSize: 12, color: '#475569' }} onClick={onClose}>닫기</button>
          <button
            disabled={selectedCount === 0 || channelCount === 0 || status === 'sending'}
            onClick={handleSend}
            style={{
              background: 'rgba(0,212,255,0.1)', border: '1px solid rgba(0,212,255,0.3)', borderRadius: 8,
              padding: '7px 18px', fontSize: 12, color: '#00d4ff', display: 'flex', alignItems: 'center', gap: 6,
              cursor: (selectedCount === 0 || channelCount === 0) ? 'not-allowed' : 'pointer',
              opacity: (selectedCount === 0 || channelCount === 0) ? 0.5 : 1,
            }}
          >
            <Send size={12} /> {status === 'sending' ? '전송 중...' : `테스트 전송 (${selectedCount})`}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * NotificationAlertSettings — 알림 설정 UI (감지 유형별 알림, 위험도별 알림 수단, 야간 모드, 테스트 알림)
 * 시스템 설정(Pro 이상)의 "알림 설정" 탭과, 베이직 등급도 접근 가능한 사이드바 "알림 설정" 메뉴 양쪽에서 재사용된다.
 */
export default function NotificationAlertSettings({ user }) {
  const [saved, setSaved] = useState(false)
  const [showTestModal, setShowTestModal] = useState(false)
  const [alertSettings, setAlertSettings] = useState({
    nightMode: false,
    threshold: CONF_THRESHOLD_DEFAULT,
  })
  const [eventAlerts, setEventAlerts] = useState(
    Object.fromEntries(ALL_EVENT_ITEMS.map(i => [i.id, true]))
  )
  const [riskChannels, setRiskChannels] = useState(DEFAULT_RISK_CHANNELS)

  useEffect(() => {
    notificationApi.getSettings().then(list => {
      const saved = Object.fromEntries(list.map(s => [s.notificationType, s.enabled]))

      if (NIGHT_MODE_TYPE in saved) {
        setAlertSettings(prev => ({ ...prev, nightMode: saved[NIGHT_MODE_TYPE] }))
      }

      // 저장된 AI 신뢰도 임계값 복원 (AI_CONF_THRESHOLD_<n> 키에서 값 파싱)
      const thresholdEntry = list.find(s => s.enabled && s.notificationType?.startsWith(CONF_THRESHOLD_PREFIX))
      if (thresholdEntry) {
        const parsed = parseInt(thresholdEntry.notificationType.slice(CONF_THRESHOLD_PREFIX.length), 10)
        if (!Number.isNaN(parsed)) {
          setAlertSettings(prev => ({ ...prev, threshold: Math.min(99, Math.max(50, parsed)) }))
        }
      }

      setEventAlerts(prev => {
        const next = { ...prev }
        ALL_EVENT_ITEMS.forEach(item => {
          if (item.type in saved) next[item.id] = saved[item.type]
        })
        return next
      })

      setRiskChannels(prev => {
        const next = {}
        RISK_LEVELS.forEach(r => {
          next[r.id] = { ...prev[r.id] }
          NOTIFY_CHANNELS.forEach(c => {
            const type = riskChannelType(r.id, c.id)
            if (type in saved) next[r.id][c.id] = saved[type]
          })
        })
        return next
      })
    })
  }, [])

  const toggleRiskChannel = (riskId, channelId) => {
    setRiskChannels(prev => ({
      ...prev,
      [riskId]: { ...prev[riskId], [channelId]: !prev[riskId][channelId] },
    }))
  }

  const toggleEventAlert = (id) => setEventAlerts(prev => ({ ...prev, [id]: !prev[id] }))

  // 위험도 무관하게 특정 채널이 하나라도 켜져 있는지 (연락처 등록 안내에 사용)
  const isChannelWanted = (channelId) => RISK_LEVELS.some(r => riskChannels[r.id][channelId])

  const handleSave = () => {
    const payload = {
      [NIGHT_MODE_TYPE]: alertSettings.nightMode,
      // 값이 키에 인코딩되는 방식이라 항상 true로 전송 - 백엔드가 기존 임계값 행을 지우고 교체
      [CONF_THRESHOLD_PREFIX + alertSettings.threshold]: true,
    }
    ALL_EVENT_ITEMS.forEach(item => {
      payload[item.type] = eventAlerts[item.id]
    })
    RISK_LEVELS.forEach(r => {
      NOTIFY_CHANNELS.forEach(c => {
        payload[riskChannelType(r.id, c.id)] = riskChannels[r.id][c.id]
      })
    })

    notificationApi.updateSettings(payload).then(() => {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    })
  }

  return (
    <>
      {showTestModal && (
        <TestNotifyModal onClose={() => setShowTestModal(false)} />
      )}
      <section className="cam-section" style={{ overflow: 'visible', minHeight: 'auto', flexShrink: 0 }}>
        <div className="section-header">
          <div className="section-title"><Bell size={14} color="#f59e0b" /><span>알림 설정</span></div>
          <button
            onClick={() => setShowTestModal(true)}
            style={{ background: 'rgba(0,212,255,0.1)', border: '1px solid rgba(0,212,255,0.3)', borderRadius: 8, padding: '6px 12px', cursor: 'pointer', fontSize: 11, color: '#00d4ff', display: 'flex', alignItems: 'center', gap: 5 }}
          >
            <Send size={11} /> 테스트 알림
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginBottom: 6 }}>
          <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600 }}>위험도별 알림 수단</div>
          <div style={{ overflowX: 'auto' }}>
            <table className="vehicle-table">
              <thead>
                <tr>
                  <th>위험도</th>
                  {NOTIFY_CHANNELS.map(c => (
                    <th key={c.id} style={{ textAlign: 'center' }}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {RISK_LEVELS.map(r => {
                  const rowEnabled = NOTIFY_CHANNELS.some(c => riskChannels[r.id][c.id])
                  return (
                    <tr key={r.id}>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: r.color, boxShadow: `0 0 6px ${r.color}`, flexShrink: 0 }} />
                          <span style={{ fontSize: 12, fontWeight: 500, color: rowEnabled ? '#e2e8f0' : '#64748b', whiteSpace: 'nowrap' }}>{r.label}</span>
                        </span>
                      </td>
                      {NOTIFY_CHANNELS.map(c => {
                        // 백엔드(NotificationSettingService.isWebNotificationAllowed)는 야간 모드가 켜져도
                        // 위험(RED) 알림은 낙상·발작 등 생명과 직결되어 웹 채널을 차단하지 않음 - UI도 동일하게 반영
                        const nightLocked = alertSettings.nightMode && c.id === 'web' && r.id !== 'red'
                        return (
                          <td key={c.id} style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={!nightLocked && !!riskChannels[r.id][c.id]}
                              disabled={nightLocked}
                              onChange={() => toggleRiskChannel(r.id, c.id)}
                              style={{ accentColor: r.color, width: 14, height: 14, cursor: nightLocked ? 'not-allowed' : 'pointer', opacity: nightLocked ? 0.35 : 1 }}
                            />
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {alertSettings.nightMode && (
            <div style={{ fontSize: 10.5, color: '#475569', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Moon size={11} /> 야간(22시~06시)에는 웹 알림이 자동으로 비활성화됩니다. 단, 위험(RED) 알림(낙상·발작 등 응급 상황)은 예외로 계속 발송됩니다.
            </div>
          )}

          {(isChannelWanted('sms') || isChannelWanted('push')) && (
            <div style={{ fontSize: 10.5, color: '#f59e0b', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8, padding: '8px 10px', display: 'flex', alignItems: 'flex-start', gap: 6 }}>
              <AlertTriangle size={12} style={{ marginTop: 1, flexShrink: 0 }} />
              <span>
                {isChannelWanted('sms') && !user?.phone && '문자(SMS) 알림을 받으려면 마이페이지에서 휴대폰 번호를 등록하세요. '}
                {isChannelWanted('push') && '모바일 Push 알림을 받으려면 앱에서 알림 권한을 허용해야 합니다.'}
              </span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 6 }}>
          <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600 }}>감지 유형별 알림</div>
          {EVENT_ALERT_GROUPS.map(group => (
            <div key={group.id}>
              <div style={{ fontSize: 10, color: '#334155', fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 }}>
                {group.label}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {group.items.map(item => (
                  <SettingRow key={item.id} label={item.label} desc={item.desc}>
                    <Toggle value={!!eventAlerts[item.id]} onChange={() => toggleEventAlert(item.id)} />
                  </SettingRow>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <SettingRow label="야간 모드" desc="야간(22시~06시)에는 위험(RED) 알림을 제외한 웹 알림을 자동으로 끕니다">
            <Toggle value={alertSettings.nightMode} onChange={v => setAlertSettings(p => ({ ...p, nightMode: v }))} />
          </SettingRow>
          <div className="setting-row">
            <div>
              <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 500 }}>AI 신뢰도 임계값</div>
              <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>이 값 이상일 때만 알림 발생</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input type="range" min={50} max={99} value={alertSettings.threshold}
                onChange={e => setAlertSettings(p => ({ ...p, threshold: +e.target.value }))}
                style={{ width: 120, accentColor: '#00d4ff' }} />
              <span style={{ fontFamily: 'Share Tech Mono', color: '#00d4ff', fontSize: 14, minWidth: 36 }}>
                {alertSettings.threshold}%
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="add-btn" style={{ padding: '8px 20px', gap: 8 }} onClick={handleSave}>
            <Save size={13} />
            {saved ? '저장되었습니다!' : '설정 저장'}
          </button>
        </div>
      </section>
    </>
  )
}
