import { useState, useEffect } from 'react'
import {
  Building2, Camera, Users, Shield, CreditCard,
  Edit3, Save, BarChart3, Activity, TrendingUp,
  Monitor, History, Lock, Siren, CheckCircle2, ChevronDown, ChevronUp,
} from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LabelList } from 'recharts'
import { cameraApi, userApi, eventApi, analysisApi, notificationApi, eventLogApi, myPageApi, emergencyApi } from '../api'
import { EVENT_TYPE_LABEL } from '../components/NotificationDetailModal'
import { resolveImageUrl } from '../utils/profileImage'

const TIER_CONFIG = {
  Basic:      { color: '#64748b', bg: 'rgba(100,116,139,0.1)', border: 'rgba(100,116,139,0.3)', maxCam: 8 },
  Pro:        { color: '#00d4ff', bg: 'rgba(0,212,255,0.1)',   border: 'rgba(0,212,255,0.3)',   maxCam: 32 },
  Enterprise: { color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)', border: 'rgba(139,92,246,0.3)',  maxCam: Infinity },
}

const ROLE_CONFIG = {
  '관리자': { color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)', border: 'rgba(139,92,246,0.3)', desc: '전체 시스템 접근 권한' },
  '운영자': { color: '#00d4ff', bg: 'rgba(0,212,255,0.1)',  border: 'rgba(0,212,255,0.3)',  desc: '지정 구역 카메라 관리' },
  '뷰어':   { color: '#64748b', bg: 'rgba(100,116,139,0.1)', border: 'rgba(100,116,139,0.3)', desc: '읽기 전용 접근' },
}

const PERMISSIONS = {
  '관리자': [
    { label: '카메라 영상 조회', allowed: true },
    { label: '이벤트 로그 조회', allowed: true },
    { label: '카메라 설정 변경', allowed: true },
    { label: 'AI 분석 설정',    allowed: true },
    { label: '사용자 관리',     allowed: true },
    { label: '시스템 설정',     allowed: true },
  ],
  '운영자': [
    { label: '카메라 영상 조회', allowed: true },
    { label: '이벤트 로그 조회', allowed: true },
    { label: '카메라 설정 변경', allowed: true },
    { label: 'AI 분석 설정',    allowed: true },
    { label: '사용자 관리',     allowed: false },
    { label: '시스템 설정',     allowed: false },
  ],
  '뷰어': [
    { label: '카메라 영상 조회', allowed: true },
    { label: '이벤트 로그 조회', allowed: true },
    { label: '카메라 설정 변경', allowed: false },
    { label: 'AI 분석 설정',    allowed: false },
    { label: '사용자 관리',     allowed: false },
    { label: '시스템 설정',     allowed: false },
  ],
}

// AI 서버 상태 표시 색상: online=녹색, offline=빨강, 그 외(점검/네트워크 불안정 등)=주황
const AI_SERVER_STATUS = {
  online:      { dot: '#10b981', label: 'Online',    bg: 'rgba(16,185,129,0.08)', border: 'rgba(16,185,129,0.25)' },
  offline:     { dot: '#ef4444', label: 'Offline',    bg: 'rgba(239,68,68,0.08)',  border: 'rgba(239,68,68,0.25)' },
  unstable:    { dot: '#f59e0b', label: '연결 불안정', bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)' },
  maintenance: { dot: '#f59e0b', label: '점검 중',     bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)' },
}
const AI_SERVER_STATUS_DEFAULT = { dot: '#f59e0b', label: '상태 확인 필요', bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)' }

// AI 시스템 상태 카드 공용 점불 표시줄
function StatusDot({ color, label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: color, boxShadow: `0 0 6px ${color}` }} />
      <span style={{ fontSize: 13, fontWeight: 700, color }}>{label}</span>
    </div>
  )
}

// 로그인 유형 코드(login_history.lh_login_type) → 표시 라벨
const LOGIN_TYPE_LABEL = { LOCAL: '일반 로그인' }

function InfoCard({ title, icon: Icon, color, children, style, badge }) {
  return (
    <section className="cam-section" style={style}>
      <div className="section-header">
        <div className="section-title">
          <Icon size={14} color={color} /><span>{title}</span>
        </div>
        {badge}
      </div>
      {children}
    </section>
  )
}

function UsageBar({ used, max, color }) {
  const pct = max === Infinity ? 30 : Math.min((used / max) * 100, 100)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ flex: 1, height: 8, background: 'rgba(255,255,255,0.05)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 4, boxShadow: `0 0 8px ${color}50`, transition: 'width 0.6s ease' }} />
      </div>
      <span style={{ fontFamily: 'Share Tech Mono', fontSize: 11, color, minWidth: 60 }}>
        {used} {max !== Infinity && `/ ${max}`}
      </span>
    </div>
  )
}

export default function MyPage({ user, onOpenQna, onNavigateCamera }) {
  const [cameras, setCameras]     = useState([])
  const [users, setUsers]         = useState([])
  const [monthlyEvents, setMonthlyEvents] = useState(null)
  const [todayDetections, setTodayDetections]   = useState(null)
  const [avgAccuracy, setAvgAccuracy]           = useState(null)
  const [priorityCounts, setPriorityCounts]     = useState(null) // null: 로딩중, false: API 연동 실패, {}: 정상(0건 포함)
  const [aiEvents, setAiEvents]                 = useState(null) // null: 로딩중, []: 데이터없음
  const [storageDays, setStorageDays]           = useState(null) // 평균 영상 보관일수
  const [aiStatus, setAiStatus]                 = useState(null) // AI 서버 상태
  const [weeklyEvents, setWeeklyEvents]         = useState(null) // 최근 7일 이벤트 발생 건수
  const [loginHistory, setLoginHistory]         = useState(null) // 최근 로그인 이력
  const [emergencyCases, setEmergencyCases]     = useState(null) // 응급 사건 목록 (null: 로딩중)
  const [expandedCaseId, setExpandedCaseId]     = useState(null) // 동선 펼침 대상 사건
  const [caseHistories, setCaseHistories]       = useState({})   // { caseId: history[] }
  const [resolvingCaseId, setResolvingCaseId]   = useState(null)
  const [editMode, setEditMode]   = useState(false)
  const [companyName, setCompanyName] = useState(user?.company || '')
  const [companySaving, setCompanySaving] = useState(false)
  const [profile, setProfile]     = useState(null) // 계정 정보(닉네임/이메일/프로필사진/회사명) — 저장 시 통째로 다시 보냄
  const [camFilter, setCamFilter] = useState('전체')

  const tier     = TIER_CONFIG[user?.tier] || TIER_CONFIG.Basic
  const roleConf = ROLE_CONFIG[user?.role] || ROLE_CONFIG['뷰어']
  const perms    = PERMISSIONS[user?.role] || PERMISSIONS['뷰어']

  useEffect(() => {
    cameraApi.getAll().then(setCameras)
    userApi.getAll().then(setUsers)
    eventApi.getMonthlyCount().then(setMonthlyEvents)
    notificationApi.getTodayCount().then(setTodayDetections)
    eventLogApi.getTodaySeverityCounts().then(setPriorityCounts).catch(() => setPriorityCounts(false))
    eventLogApi.getRecentAiEvents().then(setAiEvents)
    analysisApi.getAvgAccuracy().then(setAvgAccuracy)
    myPageApi.getStorageDays().then(setStorageDays)
    myPageApi.getAiStatus().then(setAiStatus)
    myPageApi.getWeeklyEvents().then(setWeeklyEvents).catch(() => setWeeklyEvents([]))
    myPageApi.getLoginHistory().then(setLoginHistory).catch(() => setLoginHistory([]))
    myPageApi.getProfile().then(p => {
      setProfile(p)
      if (p?.company) setCompanyName(p.company)
    })
    emergencyApi.getCases().then(setEmergencyCases).catch(() => setEmergencyCases([]))
  }, [])

  // 응급 사건 동선 펼치기 - 처음 펼칠 때만 이력 API 호출
  const toggleCaseHistory = (caseId) => {
    if (expandedCaseId === caseId) {
      setExpandedCaseId(null)
      return
    }
    setExpandedCaseId(caseId)
    if (!caseHistories[caseId]) {
      emergencyApi.getHistory(caseId)
        .then(h => setCaseHistories(prev => ({ ...prev, [caseId]: h })))
        .catch(() => setCaseHistories(prev => ({ ...prev, [caseId]: [] })))
    }
  }

  // 응급 사건 종료 처리
  const handleResolveCase = async (caseId) => {
    if (resolvingCaseId) return
    setResolvingCaseId(caseId)
    try {
      const res = await emergencyApi.resolve(caseId)
      if (res?.success) {
        setEmergencyCases(prev => (prev ?? []).map(c =>
          c.caseId === caseId ? { ...c, status: 'RESOLVED', resolvedAt: new Date().toISOString() } : c
        ))
      }
    } catch (err) {
      console.error('사건 종료 처리 실패:', err)
    } finally {
      setResolvingCaseId(null)
    }
  }

  // 회사명만 저장하는 동작이지만 백엔드 PUT /profile은 닉네임/이메일/프로필사진을 통째로 받는다.
  // 마이페이지를 열어둔 채 계정 수정 모달에서 다른 값을 바꾼 뒤 여기서 저장하면, 마운트 시점에
  // 캐시된 profile 스냅샷으로 그 변경사항이 덮어써지는 문제가 있었다 — 저장 직전에 최신 값을 다시 조회해 병합한다.
  const handleSaveCompany = () => {
    setCompanySaving(true)
    myPageApi.getProfile().then(latest => {
      const base = latest ?? profile
      return myPageApi.updateProfile({
        nickname: base?.nickname ?? user?.name,
        email: base?.email ?? user?.email,
        phone: base?.phone ?? null,
        profileImageUrl: base?.profileImageUrl ?? null,
        company: companyName.trim(),
      }).then(() => {
        setProfile({ ...base, company: companyName.trim() })
        setEditMode(false)
      })
    }).finally(() => setCompanySaving(false))
  }

  const onlineCnt  = cameras.filter(c => c.status === 'online').length
  const maxCameras = user?.cameras === -1 ? Infinity : (user?.cameras || 8)
  const uptime     = cameras.length ? ((onlineCnt / cameras.length) * 100).toFixed(1) : null

  // 최근 7일 스캐폴드(오늘 포함)에 API 결과를 병합 — 이벤트 없는 날은 0으로 채움
  const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']
  const weeklyChartData = (() => {
    if (weeklyEvents === null) return null
    const byDate = Object.fromEntries(weeklyEvents.map(r => [r.date, Number(r.count) || 0]))
    const rows = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const mm = String(d.getMonth() + 1).padStart(2, '0')
      const dd = String(d.getDate()).padStart(2, '0')
      const key = `${d.getFullYear()}-${mm}-${dd}`
      rows.push({ day: `${mm}${dd}${DAY_LABELS[d.getDay()]}`, count: byDate[key] ?? 0 })
    }
    return rows
  })()

  return (
    <div className="content">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flexShrink: 0 }}>
      {/* 상단 프로필 배너 */}
      <div className="mypage-banner">
        <div className="mypage-banner-bg" />
        <div className="mypage-avatar-wrap">
          <div className="mypage-avatar" style={{ background: (profile?.profileImageUrl ?? user?.profileImageUrl) ? `url(${resolveImageUrl(profile?.profileImageUrl ?? user?.profileImageUrl)}) center/cover` : undefined }}>
            {!(profile?.profileImageUrl ?? user?.profileImageUrl) && <Building2 size={28} color="#00d4ff" />}
          </div>
          <div>
            {editMode ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input className="net-input" style={{ width: 240 }} value={companyName}
                  onChange={e => setCompanyName(e.target.value)} disabled={companySaving} />
                <button className="add-btn" onClick={handleSaveCompany} disabled={companySaving}>
                  <Save size={12} />
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h2 className="mypage-company">{companyName}</h2>
                <button className="cam-btn" style={{ width: 24, height: 24 }} onClick={() => setEditMode(true)}>
                  <Edit3 size={11} />
                </button>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>{user?.name} ({user?.role})</span>
              <span style={{ fontSize: 11, color: '#64748b' }}>·</span>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>{user?.email}</span>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12, padding: '5px 14px', borderRadius: 20, background: tier.bg, border: `1px solid ${tier.border}`, color: tier.color, fontWeight: 600 }}>
              {user?.tier} 플랜
            </span>
            <span style={{ fontSize: 11, color: '#475569' }}>2026-12-31 만료</span>
          </div>
          {/* 영상 보관일수: camera_configs.cc_storage_time 평균 */}
          <span style={{ fontSize: 12, color: '#94a3b8' }}>
            영상 보관&nbsp;
            <span style={{ color: tier.color, fontWeight: 600, fontFamily: 'Share Tech Mono' }}>
              {storageDays !== null ? `${storageDays}일` : '—'}
            </span>
          </span>
        </div>
      </div>

      {/* 사용 현황 KPI */}
      <div className="kpi-row" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.25)' }}>
            <Activity size={18} color="#8b5cf6" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#8b5cf6' }}>{monthlyEvents !== null ? `${monthlyEvents.toLocaleString()}건` : '—'}</div>
            <div className="kpi-label">이번 달 이벤트</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)' }}>
            <BarChart3 size={18} color="#f59e0b" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#f59e0b' }}>{uptime !== null ? `${uptime}%` : '—'}</div>
            <div className="kpi-label">시스템 가동률</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(0,212,255,0.1)', border: '1px solid rgba(0,212,255,0.25)' }}>
            <TrendingUp size={18} color="#00d4ff" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#00d4ff' }}>{avgAccuracy !== null ? `${avgAccuracy}%` : '—'}</div>
            <div className="kpi-label">AI 탐지 정확도</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)' }}>
            <Activity size={18} color="#10b981" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#10b981' }}>{todayDetections !== null ? `${todayDetections.toLocaleString()}건` : '—'}</div>
            <div className="kpi-label">오늘 AI 탐지</div>
          </div>
        </div>
      </div>

      {/* AI 시스템 상태 */}
      <InfoCard title="AI 시스템 상태" icon={Monitor} color="#00d4ff">
        {aiStatus === null ? (
          <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>조회 중...</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
            {/* AI 서버 상태 */}
            {(() => {
              const s = AI_SERVER_STATUS[aiStatus.ai_server] ?? AI_SERVER_STATUS_DEFAULT
              return (
                <div style={{ padding: '12px 14px', background: s.bg, border: `1px solid ${s.border}`, borderRadius: 10 }}>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>AI 서버</div>
                  <StatusDot color={s.dot} label={s.label} />
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>
                    {aiStatus.device === 'cuda' ? 'GPU 가속' : 'CPU 모드'}
                  </div>
                </div>
              )
            })()}
            {/* SGDRegressor 모델 — /status가 매번 로드를 시도하므로 unloaded는 실제 로드 실패로 간주 */}
            {(() => {
              const loaded = aiStatus.models?.sgd_regressor === 'loaded' || aiStatus.models?.xgboost === 'loaded'
              const color = loaded ? '#10b981' : '#ef4444'
              return (
                <div style={{ padding: '12px 14px', background: loaded ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)', border: `1px solid ${loaded ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)'}`, borderRadius: 10 }}>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>SGDRegressor</div>
                  <StatusDot color={color} label={loaded ? 'Loaded' : 'Unloaded'} />
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>이벤트 심각도 분류 모델</div>
                </div>
              )
            })()}
            {/* YOLOv8 모델 — 이 AI 서버에는 아직 등록되지 않은 모듈이라 unloaded는 오류가 아닌 미등록 상태(주황) */}
            {(() => {
              const loaded = aiStatus.models?.yolov8 === 'loaded'
              const color = loaded ? '#10b981' : '#f59e0b'
              return (
                <div style={{ padding: '12px 14px', background: loaded ? 'rgba(16,185,129,0.08)' : 'rgba(245,158,11,0.08)', border: `1px solid ${loaded ? 'rgba(16,185,129,0.25)' : 'rgba(245,158,11,0.25)'}`, borderRadius: 10 }}>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>YOLOv8</div>
                  <StatusDot color={color} label={loaded ? 'Loaded' : 'Standby'} />
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>낙상 감지 모델</div>
                </div>
              )
            })()}
            {/* GPU / 활성 카메라 — GPU 가속 중이면 초록, CPU 전용이면 주황(오류 아님) */}
            {aiStatus.gpu?.available ? (
              <div style={{ padding: '12px 14px', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)', borderRadius: 10 }}>
                <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>GPU</div>
                <StatusDot color="#10b981" label={`${aiStatus.gpu.memory_used_gb ?? '?'} / ${aiStatus.gpu.memory_total_gb ?? '?'} GB`} />
                <div style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>
                  {aiStatus.gpu.name ?? 'NVIDIA GPU'}
                  {aiStatus.gpu.temperature_c != null && ` · ${aiStatus.gpu.temperature_c}°C`}
                </div>
              </div>
            ) : (
              <div style={{ padding: '12px 14px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 10 }}>
                <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>GPU</div>
                <StatusDot color="#f59e0b" label="CPU 전용" />
                <div style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>
                  활성 카메라 {aiStatus.active_cameras ?? 0}대 · 낙상 감지 중
                </div>
              </div>
            )}
          </div>
        )}
      </InfoCard>

      {/* 오늘 위험도 현황 */}
      <InfoCard title="오늘 위험도 현황" icon={Activity} color="#f59e0b">
        {priorityCounts === null ? (
          <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>
            불러오는 중입니다...
          </div>
        ) : priorityCounts === false ? (
          <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>
            이벤트 API 연동 대기 중입니다.
          </div>
        ) : Object.values(priorityCounts).every(v => !v) ? (
          <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>
            오늘 발생한 이벤트가 없습니다.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
            {[
              { key: 'low',      label: '낮음', dot: '#10b981', bg: 'rgba(16,185,129,0.08)',  border: 'rgba(16,185,129,0.25)'  },
              { key: 'medium',   label: '보통', dot: '#f59e0b', bg: 'rgba(245,158,11,0.08)',  border: 'rgba(245,158,11,0.25)'  },
              { key: 'high',     label: '높음', dot: '#f97316', bg: 'rgba(249,115,22,0.08)',  border: 'rgba(249,115,22,0.25)'  },
              { key: 'critical', label: '긴급', dot: '#ef4444', bg: 'rgba(239,68,68,0.08)',   border: 'rgba(239,68,68,0.25)'   },
            ].map(({ key, label, dot, bg, border }) => (
              <div key={key} style={{ padding: '12px 14px', background: bg, border: `1px solid ${border}`, borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: dot, flexShrink: 0, boxShadow: `0 0 6px ${dot}` }} />
                <div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: dot, fontFamily: 'Share Tech Mono' }}>
                    {Number(priorityCounts[key] ?? 0).toLocaleString()}건
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{label}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </InfoCard>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        {/* 구독 현황 및 이벤트 발생 횟수 */}
        <InfoCard title="구독 현황 및 이벤트 발생 횟수" icon={CreditCard} color="#f59e0b">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: tier.bg, border: `1px solid ${tier.border}`, borderRadius: 8 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: tier.color, fontFamily: 'Rajdhani' }}>{user?.tier} 플랜</div>
                <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>2026-12-31 만료</div>
              </div>
              {user?.tier !== 'Enterprise' && (
                <button
                  className="add-btn"
                  style={{ borderColor: tier.color, color: tier.color, background: tier.bg }}
                  onClick={() => {
                    window.alert('관리자에게 문의하세요')
                    onOpenQna?.()
                  }}
                >
                  업그레이드
                </button>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748b', marginBottom: 6 }}>
                  <span><Camera size={10} /> 카메라 사용량</span>
                  <TrendingUp size={11} color="#10b981" />
                </div>
                <UsageBar used={user?.cameraUsed || 0} max={maxCameras} color="#00d4ff" />
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>
                  <Users size={10} /> 사용자 계정
                </div>
                <UsageBar
                  used={users.length}
                  max={user?.tier === 'Enterprise' ? Infinity : user?.tier === 'Pro' ? 10 : 3}
                  color="#10b981"
                />
              </div>
            </div>

            {/* 최근 7일 이벤트 발생 그래프 */}
            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Activity size={10} /> 최근 7일 이벤트 발생
              </div>
              {weeklyChartData === null ? (
                <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>조회 중...</div>
              ) : (
                <ResponsiveContainer width="100%" height={140}>
                  <BarChart data={weeklyChartData} margin={{ top: 16, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="day" tick={{ fill: '#475569', fontSize: 9 }} axisLine={false} tickLine={false} interval={0} />
                    <YAxis tick={{ fill: '#475569', fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                      contentStyle={{ background: 'rgba(10,16,32,0.95)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8, fontSize: 11 }}
                      labelStyle={{ color: '#64748b' }}
                      itemStyle={{ color: '#f59e0b' }}
                      formatter={(value) => [`${value}건`, '이벤트']}
                    />
                    {/* isAnimationActive=false: 상단 시계가 1초마다 리렌더링해 애니메이션이 반복되면 라벨이 깜빡임 */}
                    <Bar dataKey="count" name="이벤트" fill="#f59e0b" fillOpacity={0.8} radius={[2, 2, 0, 0]} isAnimationActive={false}>
                      <LabelList dataKey="count" position="top" fill="#f59e0b" fontSize={10} fontFamily="Share Tech Mono" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div style={{ fontSize: 11, color: '#334155', textAlign: 'center' }}>
              카메라 추가 구매 문의: contact@smarteye.kr
            </div>
          </div>
        </InfoCard>

        {/* 내 권한 및 보안 레벨 */}
        <InfoCard title="내 권한 및 보안 레벨" icon={Shield} color="#8b5cf6">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', background: roleConf.bg, border: `1px solid ${roleConf.border}`, borderRadius: 8 }}>
              <Shield size={18} color={roleConf.color} />
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: roleConf.color, fontFamily: 'Rajdhani' }}>{user?.role}</div>
                <div style={{ fontSize: 11, color: '#475569', marginTop: 1 }}>{roleConf.desc}</div>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Lock size={10} /> 부여된 권한
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {perms.map(p => (
                  <div key={p.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                    <div style={{ width: 5, height: 5, borderRadius: '50%', background: p.allowed ? '#10b981' : '#334155', flexShrink: 0 }} />
                    <span style={{ color: p.allowed ? '#94a3b8' : '#334155' }}>{p.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </InfoCard>
      </div>

      {/* AI 이벤트 이력 (차량 관련 제외) */}
      <InfoCard title="AI 이벤트 이력" icon={Activity} color="#8b5cf6">
        {aiEvents === null ? (
          // 로딩 중
          <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>
            불러오는 중...
          </div>
        ) : aiEvents.length === 0 ? (
          // 데이터 없음
          <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>
            오늘 AI 이벤트가 없습니다.
          </div>
        ) : (
          <table className="vehicle-table">
            <thead>
              <tr>
                <th>시간</th>
                <th>이벤트</th>
                <th>위치</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {aiEvents.map(ev => {
                // el_detected_at에서 시:분만 추출
                const time = ev.el_detected_at
                  ? new Date(ev.el_detected_at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
                  : '—'

                // 상태별 색상 매핑
                const statusColor =
                  ev.el_status === '확인 완료' || ev.el_status === '출동 완료' ? '#10b981'
                  : ev.el_status === '확인 중' ? '#f59e0b'
                  : '#64748b'

                return (
                  <tr key={ev.el_event_id}>
                    <td className="mono" style={{ fontSize: 11 }}>{time}</td>
                    <td style={{ fontSize: 11, color: '#e2e8f0', fontWeight: 500 }}>{ev.el_event_title || '—'}</td>
                    <td style={{ fontSize: 11, color: '#94a3b8' }}>{ev.el_location_name || '—'}</td>
                    <td>
                      <span style={{
                        fontSize: 10, padding: '2px 8px', borderRadius: 20,
                        background: `${statusColor}15`,
                        border: `1px solid ${statusColor}40`,
                        color: statusColor,
                      }}>
                        {ev.el_status || '—'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </InfoCard>

      {/* 응급 사건 이력 (낙상/발작 등) — 사건별 동선 확인·종료 처리 */}
      <InfoCard title="응급 사건 이력" icon={Siren} color="#ef4444">
        {emergencyCases === null ? (
          <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>
            불러오는 중...
          </div>
        ) : emergencyCases.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>
            기록된 응급 사건이 없습니다.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {emergencyCases.map(c => {
              const active = c.status === 'ACTIVE'
              const expanded = expandedCaseId === c.caseId
              const history = caseHistories[c.caseId]
              return (
                <div key={c.caseId} style={{
                  border: `1px solid ${active ? 'rgba(239,68,68,0.25)' : 'rgba(255,255,255,0.06)'}`,
                  background: active ? 'rgba(239,68,68,0.04)' : 'rgba(255,255,255,0.02)',
                  borderRadius: 8, overflow: 'hidden',
                }}>
                  <div
                    onClick={() => toggleCaseHistory(c.caseId)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', cursor: 'pointer' }}
                  >
                    <span style={{
                      fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 20, flexShrink: 0,
                      background: active ? 'rgba(239,68,68,0.14)' : 'rgba(16,185,129,0.12)',
                      color: active ? '#ef4444' : '#10b981',
                    }}>
                      {active ? '진행 중' : '종료됨'}
                    </span>
                    <span style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, flexShrink: 0 }}>
                      {EVENT_TYPE_LABEL[c.eventType] ?? c.eventType}
                    </span>
                    <span style={{ fontSize: 11, color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                      {c.cameraName || (c.cameraId != null ? `카메라 ${c.cameraId}` : '—')}{c.locationName ? ` · ${c.locationName}` : ''}
                    </span>
                    <span className="mono" style={{ fontSize: 11, color: '#475569', flexShrink: 0 }}>
                      {c.createdAt ? new Date(c.createdAt).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}
                    </span>
                    {active && (
                      <button
                        onClick={e => { e.stopPropagation(); handleResolveCase(c.caseId) }}
                        disabled={resolvingCaseId === c.caseId}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0,
                          background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.4)',
                          borderRadius: 6, padding: '3px 10px', fontSize: 10.5, color: '#10b981',
                          cursor: resolvingCaseId === c.caseId ? 'not-allowed' : 'pointer',
                          opacity: resolvingCaseId === c.caseId ? 0.6 : 1,
                        }}
                      >
                        <CheckCircle2 size={10} /> {resolvingCaseId === c.caseId ? '처리 중...' : '사건 종료'}
                      </button>
                    )}
                    {expanded ? <ChevronUp size={13} color="#475569" /> : <ChevronDown size={13} color="#475569" />}
                  </div>
                  {expanded && (
                    <div style={{ padding: '0 12px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {history === undefined ? (
                        <div style={{ fontSize: 11, color: '#334155' }}>동선 불러오는 중...</div>
                      ) : history.length === 0 ? (
                        <div style={{ fontSize: 11, color: '#334155' }}>기록된 위치 이력이 없습니다.</div>
                      ) : (
                        history.map(h => (
                          <div key={h.historyId} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                            <span style={{ color: '#64748b', fontFamily: 'Share Tech Mono', flexShrink: 0 }}>
                              {h.detectedAt ? new Date(h.detectedAt).toLocaleTimeString('ko-KR', { hour12: false }) : '—'}
                            </span>
                            <span style={{ color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {h.cameraName || `카메라 ${h.cameraId}`}{h.locationName ? ` · ${h.locationName}` : ''}
                            </span>
                            <span style={{ color: '#f59e0b', flexShrink: 0 }}>
                              {EVENT_TYPE_LABEL[h.eventType] ?? h.eventType}
                            </span>
                            {typeof h.confidence === 'number' && (
                              <span style={{ color: '#475569', flexShrink: 0 }}>{Math.round(h.confidence * 100)}%</span>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </InfoCard>

      {/* 최근 로그인 이력 — login_history 테이블 실데이터 (User-Agent·GeoIP 미수집이라 브라우저/OS/지역은 표시하지 않음) */}
      <InfoCard title="최근 로그인 이력" icon={History} color="#00d4ff">
        {loginHistory === null ? (
          <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>
            불러오는 중...
          </div>
        ) : loginHistory.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '18px 0', fontSize: 12, color: '#334155' }}>
            로그인 기록이 없습니다.
          </div>
        ) : (
          <table className="vehicle-table">
            <thead>
              <tr><th>일시</th><th>유형</th><th>IP</th><th>상태</th></tr>
            </thead>
            <tbody>
              {loginHistory.map(log => {
                const success = log.status === 'SUCCESS'
                return (
                  <tr key={log.id}>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {log.createdAt ? new Date(log.createdAt).toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-'}
                    </td>
                    <td style={{ fontSize: 11, color: '#94a3b8' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Monitor size={10} color="#475569" /> {LOGIN_TYPE_LABEL[log.loginType] ?? log.loginType ?? '-'}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: 11, color: '#94a3b8' }}>{log.ipAddress || '-'}</td>
                    <td>
                      <span style={{ fontSize: 10, display: 'flex', alignItems: 'center', gap: 5, color: success ? '#10b981' : '#ef4444' }}>
                        <div style={{ width: 5, height: 5, borderRadius: '50%', background: success ? '#10b981' : '#ef4444' }} />
                        {success ? '성공' : '실패'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </InfoCard>

      {/* 카메라 현황 요약 */}
      <InfoCard title="연결된 카메라 현황" icon={Camera} color="#00d4ff" style={{ overflow: 'visible' }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
          {[
            { key: '전체',    label: '전체',     color: '#94a3b8' },
            { key: 'online',  label: '온라인',   color: '#10b981' },
            { key: 'offline', label: '오프라인', color: '#ef4444' },
          ].map(({ key, label, color }) => (
            <button
              key={key}
              onClick={() => setCamFilter(key)}
              style={{
                display: 'flex', alignItems: 'center', gap: 5,
                padding: '4px 12px', borderRadius: 20, fontSize: 11,
                cursor: 'pointer',
                fontWeight: camFilter === key ? 700 : 400,
                background: camFilter === key ? `${color}18` : 'rgba(255,255,255,0.02)',
                border: `1px solid ${camFilter === key ? color : '#1e2d3d'}`,
                color: camFilter === key ? color : '#475569',
                transition: 'all 0.15s',
              }}
            >
              <div style={{ width: 5, height: 5, borderRadius: '50%', background: color }} />
              {label}
            </button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {cameras
            .slice(0, maxCameras === Infinity ? cameras.length : Math.min(maxCameras, cameras.length))
            .filter(cam => camFilter === '전체' || cam.status === camFilter)
            .map(cam => (
            <div key={cam.id} onClick={() => onNavigateCamera?.(cam.id)} style={{
              padding: '8px 12px',
              background: 'rgba(255,255,255,0.02)',
              border: `1px solid ${cam.status === 'online' ? 'rgba(16,185,129,0.2)' : cam.status === 'offline' ? 'rgba(239,68,68,0.15)' : 'rgba(245,158,11,0.15)'}`,
              borderRadius: 7,
              cursor: 'pointer',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                <span style={{ fontSize: 11, color: '#e2e8f0', fontWeight: 500 }}>{cam.name}</span>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: cam.status === 'online' ? '#10b981' : cam.status === 'offline' ? '#ef4444' : '#f59e0b' }} />
              </div>
              <div style={{ fontSize: 10, color: '#475569' }}>{cam.location || '—'} · {cam.resolution}</div>
            </div>
          ))}
        </div>
      </InfoCard>

      </div>
    </div>
  )
}
