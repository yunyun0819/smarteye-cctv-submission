import { useState, useEffect, useRef } from 'react'
import {
  Shield, Users, Key, Activity, Clock,
  Search, Plus, Trash2, LogOut, Lock, Unlock,
  CheckCircle, XCircle, AlertTriangle,
  Monitor, ChevronDown, Save, X,
  UserPlus, ShieldAlert, Mail, Building2, FileText,
  MessageCircle, Megaphone, ArrowLeft, Bell, RefreshCw, WifiOff,
} from 'lucide-react'
import { adminApi } from '../api/admin'
import { cameraApi, notificationApi } from '../api'
import NotificationModal from '../components/NotificationModal'
import AdminNotificationList from './AdminNotificationList'

// ── Mock Data ──────────────────────────────────────────────────
const INIT_USERS = [
  { id: 1, name: '김관리자',  email: 'demo@company.com',     role: '관리자', tier: 'Pro',        status: 'online',  lastLogin: '2026-06-05 14:30', joinDate: '2025-01-15', max_security_level: 3, failedLogins: 0, locked: false, company: '스마트 물류 주식회사' },
  { id: 2, name: '이공장장',  email: 'admin@factory.kr',     role: '관리자', tier: 'Enterprise', status: 'online',  lastLogin: '2026-06-05 11:45', joinDate: '2024-12-01', max_security_level: 3, failedLogins: 0, locked: false, company: '한국 공장 관리' },
  { id: 3, name: '박테스트',  email: 'test@test.com',        role: '운영자', tier: 'Basic',      status: 'offline', lastLogin: '2026-06-03 16:20', joinDate: '2026-01-10', max_security_level: 2, failedLogins: 0, locked: false, company: '개인' },
  { id: 4, name: '최보안',    email: 'security@smarteye.kr', role: '운영자', tier: 'Pro',        status: 'offline', lastLogin: '2026-05-28 10:30', joinDate: '2025-08-01', max_security_level: 2, failedLogins: 0, locked: false, company: 'SmartEye' },
  { id: 5, name: '정경비',    email: 'guard@smarteye.kr',    role: '뷰어',   tier: 'Basic',      status: 'offline', lastLogin: '2026-05-20 08:15', joinDate: '2025-11-30', failedLogins: 3, locked: true,  company: 'SmartEye' },
  { id: 6, name: '이경비',    email: 'ops@smarteye.kr',      role: '운영자', tier: 'Pro',        status: 'online',  lastLogin: '2026-06-05 09:15', joinDate: '2025-03-22', max_security_level: 2, failedLogins: 0, locked: false, company: '스마트 물류 주식회사' },
  { id: 7, name: '박모니터',  email: 'monitor@smarteye.kr',  role: '뷰어',   tier: 'Pro',        status: 'offline', lastLogin: '2026-06-04 18:00', joinDate: '2025-06-10', failedLogins: 1, locked: false, company: '스마트 물류 주식회사' },
]

// ── 카메라 실시간 미리보기 (Monitoring.jsx 그리드를 카메라 추가/사이드바 없이 재사용) ──
const CAMERA_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
const CAMERA_GRADIENTS = [
  'linear-gradient(135deg, #0a1628 0%, #0d2040 50%, #091520 100%)',
  'linear-gradient(135deg, #0a1a14 0%, #0d2a20 50%, #091510 100%)',
  'linear-gradient(135deg, #1a1208 0%, #2a1e0d 50%, #150e05 100%)',
  'linear-gradient(135deg, #12080a 0%, #200d12 50%, #100609 100%)',
  'linear-gradient(135deg, #080a1a 0%, #0d1028 50%, #060812 100%)',
]
const CAM_STATUS_COLOR = { ONLINE: '#10b981', OFFLINE: '#ef4444', ERROR: '#f59e0b' }
const CAM_STATUS_LABEL = { ONLINE: '온라인', OFFLINE: '오프라인', ERROR: '오류' }

// Monitoring.jsx CameraFeed와 동일한 갱신 로직: 스트림 실패 3회 재확인 → ERROR 전환,
// 오버레이 [갱신] 버튼으로 상태 리셋(onRetry) 또는 스트림 재연결
const MAX_SIGNAL_CHECKS = 3
const SIGNAL_RETRY_DELAY_MS = 1500

function AdminCameraFeed({ cam, index, refreshKey, onRetry, onStreamFail }) {
  const [streamError, setStreamError] = useState(false)
  const [localRetry, setLocalRetry] = useState(0)
  const failCountRef = useRef(0)
  const now = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
  const streamUrl = cam.rtsp && cam.status === 'ONLINE'
    ? `${CAMERA_BASE_URL}/api/camera/preview/stream?rtsp=${encodeURIComponent(cam.rtsp)}&_t=${refreshKey}_${localRetry}`
    : null

  useEffect(() => {
    setStreamError(false)
    failCountRef.current = 0
  }, [refreshKey, cam.status])

  const handleStreamError = () => {
    failCountRef.current += 1
    if (failCountRef.current >= MAX_SIGNAL_CHECKS) {
      setStreamError(true)
      onStreamFail && onStreamFail(cam.id)
      return
    }
    // 신호 재확인: 잠시 후 스트림을 다시 연결 시도
    setTimeout(() => setLocalRetry(k => k + 1), SIGNAL_RETRY_DELAY_MS)
  }

  const handleStreamRetry = (e) => {
    e.stopPropagation()
    setStreamError(false)
    failCountRef.current = 0
    setLocalRetry(k => k + 1)
  }

  const handleErrorRetry = (e) => {
    e.stopPropagation()
    onRetry && onRetry(cam.id)
  }

  return (
    <div className="mon-cam-card" style={{ animationDelay: `${index * 0.06}s` }}>
      <div className="cam-feed" style={{ background: CAMERA_GRADIENTS[index % CAMERA_GRADIENTS.length] }}>
        {streamUrl && !streamError && (
          <img
            src={streamUrl}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0 }}
            alt={cam.name}
            onError={handleStreamError}
          />
        )}
        <div className="scanline" />
        <div className="cam-grid" />
        {cam.status === 'OFFLINE' && (
          <div className="cam-offline-overlay">
            <XCircle size={22} color="#f87171" />
            <span>신호 없음</span>
          </div>
        )}
        {cam.status === 'ERROR' && (
          <div className="cam-offline-overlay" style={{ color: '#f59e0b', gap: 10 }}>
            <AlertTriangle size={22} color="#f59e0b" />
            <span style={{ fontSize: 13, fontWeight: 600 }}>연결 오류</span>
            <span style={{ fontSize: 11, color: 'rgba(245,158,11,0.7)' }}>카메라 연결이 끊어졌습니다</span>
            <button
              onClick={handleErrorRetry}
              style={{
                marginTop: 4, padding: '5px 14px',
                background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.5)',
                borderRadius: 6, color: '#f59e0b', fontSize: 12, fontWeight: 600,
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
              }}
            >
              <RefreshCw size={12} /> 갱신
            </button>
          </div>
        )}
        {streamError && cam.status === 'ONLINE' && (
          <div className="cam-offline-overlay" style={{ color: '#94a3b8', gap: 10 }}>
            <WifiOff size={20} color="#94a3b8" />
            <span style={{ fontSize: 13, fontWeight: 600 }}>스트림 오류</span>
            <button
              onClick={handleStreamRetry}
              style={{
                marginTop: 4, padding: '5px 14px',
                background: 'rgba(148,163,184,0.1)', border: '1px solid rgba(148,163,184,0.3)',
                borderRadius: 6, color: '#94a3b8', fontSize: 12, fontWeight: 600,
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
              }}
            >
              <RefreshCw size={12} /> 갱신
            </button>
          </div>
        )}
        <div className="cam-top">
          <span className="cam-name">{cam.name}</span>
          {cam.status === 'ONLINE'
            ? <span className="live-badge"><span className="live-dot" /> LIVE</span>
            : <span className="live-badge" style={{ color: CAM_STATUS_COLOR[cam.status], background: `${CAM_STATUS_COLOR[cam.status]}15`, borderColor: `${CAM_STATUS_COLOR[cam.status]}30` }}>
                {CAM_STATUS_LABEL[cam.status]}
              </span>
          }
        </div>
        <div className="cam-bar">
          <span className="cam-time">{cam.location || cam.ip || '—'} · {now}</span>
        </div>
      </div>
    </div>
  )
}

// ── 사이드바 그룹 정의 ─────────────────────────────────────────
const SIDEBAR_GROUPS = [
  {
    key: 'user-mgmt', label: '사용자 관리', Icon: Users,
    items: [
      { key: 'users',     label: '사용자 목록', Icon: Users     },
      { key: 'companies', label: '회사 관리',   Icon: Building2 },
    ],
  },
  {
    key: 'log-mgmt', label: '로그 관리', Icon: Activity,
    items: [
      { key: 'history', label: '로그인 이력', Icon: Clock    },
      { key: 'audit',   label: '감사 로그',   Icon: Activity },
    ],
  },
  {
    key: 'settings-mgmt', label: '설정 관리', Icon: Shield,
    items: [
      { key: 'perms',    label: '권한 부여',      Icon: Key      },
      { key: 'terms',    label: '이용 약관 관리',  Icon: FileText },
      { key: 'security', label: '보안 설정',       Icon: Shield   },
    ],
  },
  {
    key: 'ops-mgmt', label: '운영 관리', Icon: Megaphone,
    items: [
      { key: 'qna',    label: 'Q&A 관리', Icon: MessageCircle },
      { key: 'notice', label: '공지/메세지 관리', Icon: Megaphone },
    ],
  },
]

// 관리자 등급은 '총관리자' 1종류로 통합됨
const ADMIN_LEVEL_CFG = {
  '총관리자': { color: '#ef4444', bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.3)' },
}

const ALL_TABS = ['users', 'companies', 'perms', 'terms', 'history', 'audit', 'security', 'admins', 'qna', 'notice']

const INIT_SECURITY = {
  minPasswordLength: 8,
  requireUppercase: true,
  requireNumber: true,
  requireSpecial: false,
  passwordExpireDays: 90,
  sessionTimeoutMinutes: 30,
  maxFailedLogins: 5,
  ipWhitelist: [],
}

// security 상태 키 → security_setting.ss_name 매핑 (IP_WHITELIST는 다건이라 별도 처리)
const SS_NAME_MAP = {
  minPasswordLength: 'MIN_PASSWORD_LENGTH',
  requireUppercase: 'REQUIRE_UPPERCASE',
  requireNumber: 'REQUIRE_NUMBER',
  requireSpecial: 'REQUIRE_SPECIAL',
  passwordExpireDays: 'PASSWORD_EXPIRE_DAYS',
  sessionTimeoutMinutes: 'SESSION_TIMEOUT_MINUTES',
  maxFailedLogins: 'MAX_FAILED_LOGINS',
}
const SS_BOOLEAN_KEYS = ['requireUppercase', 'requireNumber', 'requireSpecial']

// ── Config ─────────────────────────────────────────────────────
const PERM_ROWS = ['카메라 영상 조회', '이벤트 로그 조회', '카메라 설정 변경', 'AI 분석 설정', '사용자 관리', '시스템 설정', 'AI 영상 분석']
// PERM_ROWS[i] ↔ PERM_KEYS[i] (AuthorityVO 컬럼명)
const PERM_KEYS = ['au_camera_sel', 'au_event_sel', 'au_camera_setting', 'au_ai_analyze_setting', 'au_user_management', 'au_system_setting', 'au_ai_video_analysis']
// authority.au_role은 DB에 영어(manager/operator/viewer)로 저장됨 → 화면에는 한국어로 표시
const AU_ROLE_LABEL = { MANAGER: '관리자', OPERATOR: '운영자', VIEWER: '뷰어' }

// users.u_role — 화면 표시는 한국어, DB 조회/추가/수정 시에는 영어 대문자(MANAGER/OPERATOR/VIEWER)로 주고받는다
const ROLE_KO_TO_EN = { '관리자': 'MANAGER', '운영자': 'OPERATOR', '뷰어': 'VIEWER' }
const ROLE_EN_TO_KO = { MANAGER: '관리자', OPERATOR: '운영자', VIEWER: '뷰어' }

// ── 권한 초기값 (Spring DVO List<AuthorityVO> 형태, DB 컬럼명 기준) ──────
const INIT_AUTHORITY = [
  { au_id: 1, au_role: '관리자', au_camera_sel: 1, au_event_sel: 1, au_camera_setting: 1, au_ai_analyze_setting: 1, au_user_management: 1, au_system_setting: 1, au_ai_video_analysis: 1, au_reg: '2026-01-01 00:00:00' },
  { au_id: 2, au_role: '운영자', au_camera_sel: 1, au_event_sel: 1, au_camera_setting: 1, au_ai_analyze_setting: 1, au_user_management: 0, au_system_setting: 0, au_ai_video_analysis: 1, au_reg: '2026-01-01 00:00:00' },
  { au_id: 3, au_role: '뷰어',   au_camera_sel: 1, au_event_sel: 1, au_camera_setting: 0, au_ai_analyze_setting: 0, au_user_management: 0, au_system_setting: 0, au_ai_video_analysis: 0, au_reg: '2026-01-01 00:00:00' },
]

const ROLE_CFG = {
  '관리자': { color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)', border: 'rgba(139,92,246,0.3)' },
  '운영자': { color: '#00d4ff', bg: 'rgba(0,212,255,0.1)',   border: 'rgba(0,212,255,0.25)' },
  '뷰어':   { color: '#e2e8f0', bg: 'rgba(100,116,139,0.1)', border: 'rgba(100,116,139,0.2)' },
}

const TIER_CFG = {
  'Enterprise': { color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)' },
  'Pro':        { color: '#00d4ff', bg: 'rgba(0,212,255,0.1)'   },
  'Basic':      { color: '#e2e8f0', bg: 'rgba(100,116,139,0.1)' },
}

// u_status: ACTIVE(활성화) / SUSPENDED(잠금) / WITHDRAWN(탈퇴됨)
const USER_STATUS_CFG = {
  ACTIVE:    { label: '활성화', color: '#10b981' },
  SUSPENDED: { label: '잠금',   color: '#f59e0b' },
  WITHDRAWN: { label: '탈퇴됨', color: '#ef4444' },
}

// cmp_status: PENDING(승인대기) / ACTIVE(활성) / SUSPENDED(잠금) / WITHDRAWN(비활성화)
const COMPANY_STATUS_CFG = {
  PENDING:   { label: '승인대기', color: '#f59e0b' },
  ACTIVE:    { label: '활성',    color: '#10b981' },
  SUSPENDED: { label: '잠금',    color: '#D4AF37' },
  WITHDRAWN: { label: '비활성화', color: '#ef4444' },
}

// 회사 목록 정렬 순서 : 미승인 → (활성/잠금) → 비활성화
const COMPANY_STATUS_ORDER = { PENDING: 0, ACTIVE: 1, SUSPENDED: 1, WITHDRAWN: 2 }

const AUDIT_TYPE_CFG = {
  CREATE: { color: '#10b981', bg: 'rgba(16,185,129,0.1)'  },
  UPDATE: { color: '#00d4ff', bg: 'rgba(0,212,255,0.08)'  },
  DELETE: { color: '#ef4444', bg: 'rgba(239,68,68,0.1)'   },
  LOCK:   { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)'  },
}

// DB u_plan (NONE/BASIC/PRO/ENTERPRISE) → 화면 표시용 TierBadge 라벨
function normalizePlan(plan) {
  const p = (plan || '').toUpperCase()
  if (p === 'BASIC') return 'Basic'
  if (p === 'PRO') return 'Pro'
  if (p === 'ENTERPRISE') return 'Enterprise'
  return 'NONE'
}

// 역할별 보안 레벨: 관리자 3 / 운영자 2 / 뷰어 1
// 관리자 계정(총관리자·운영관리자·조회관리자, 현재의 MASTERADMIN 등)은 이 보안 레벨 체계를 쓰지 않음 → null
function securityLevelForRole(role) {
  if (role === '관리자') return 3
  if (role === '운영자') return 2
  if (role === '뷰어') return 1
  return null
}

// 백엔드 UsersVO(DB 컬럼명 기준) → 화면에서 쓰는 사용자 객체로 변환
function mapUserFromApi(u) {
  return {
    id: u.u_id,
    name: u.u_nickname,
    email: u.u_email,
    company: u.u_company || '개인',
    role: ROLE_EN_TO_KO[u.u_role] || u.u_role || '—',
    tier: normalizePlan(u.u_plan),
    status: u.u_status, // ACTIVE / WITHDRAWN / SUSPENDED
    lastLogin: u.u_last_login_at || '—',
    joinDate: u.u_created_at ? u.u_created_at.slice(0, 10) : '—',
    max_security_level: securityLevelForRole(ROLE_EN_TO_KO[u.u_role] || u.u_role),
    failedLogins: u.u_failed_login_attempts || 0,
    locked: u.u_status === 'SUSPENDED',
    accountType: u.u_account_type,
    provider: u.u_provider,
    emailVerified: u.u_is_email_verified === 1,
    employeeId: u.u_employee_id,
    employeeNo: u.u_employee_id, // 사원번호
    companyId: u.cmp_id || null,
    profileImageUrl: u.u_profile_image_url || null,
    providerId: u.u_provider_id || null,
    lockedUntil: u.u_locked_until || null,
    createdAt: u.u_created_at || null,
    updatedAt: u.u_updated_at || null,
    deletedAt: u.u_deleted_at || null,
    isAdmin: u.u_is_admin === 1,
  }
}

// 백엔드 UsersVO(u_is_admin=1) → 화면에서 쓰는 관리자 계정 객체로 변환
// 관리자 등급은 '총관리자' 1종류로 통합되어 u_role은 사용하지 않음(null)
function mapAdminFromApi(u) {
  return {
    id: u.u_id,
    name: u.u_nickname,
    email: u.u_email,
    lastLogin: u.u_last_login_at || '—',
    status: u.u_status, // ACTIVE(활성화) / SUSPENDED(잠금) / WITHDRAWN(탈퇴됨)
    locked: u.u_status === 'SUSPENDED',
  }
}

// ── Helper Components ──────────────────────────────────────────
function Th({ children, onClick }) {
  return (
    <th onClick={onClick} style={{ padding: '7px 10px', textAlign: 'left', fontSize: 10, color: '#e2e8f0', fontWeight: 700, borderBottom: '1px solid #1e2d3d', letterSpacing: 0.8, textTransform: 'uppercase', background: 'rgba(0,0,0,0.25)', whiteSpace: 'nowrap', cursor: onClick ? 'pointer' : 'default', userSelect: onClick ? 'none' : 'auto' }}>
      {children}
    </th>
  )
}

function Td({ children, style }) {
  return (
    <td style={{ padding: '8px 10px', fontSize: 12, borderBottom: '1px solid #0f1923', ...style }}>
      {children}
    </td>
  )
}

function RoleBadge({ role }) {
  const c = ROLE_CFG[role] || ROLE_CFG['뷰어']
  return (
    <span style={{ fontSize: 10, padding: '2px 9px', borderRadius: 20, background: c.bg, border: `1px solid ${c.border}`, color: c.color, fontWeight: 700, whiteSpace: 'nowrap' }}>
      {role}
    </span>
  )
}

function TierBadge({ tier }) {
  const c = TIER_CFG[tier] || TIER_CFG['Basic']
  return (
    <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, background: c.bg, color: c.color, fontWeight: 500 }}>
      {tier}
    </span>
  )
}

function Card({ title, icon: Icon, iconColor = '#00d4ff', children, action }) {
  return (
    <div style={{ background: '#0f1923', border: '1px solid #1e2d3d', borderRadius: 12, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Icon size={14} color={iconColor} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: '#ffffff', whiteSpace: 'nowrap' }}>{title}</span>
        </div>
        {action && <div style={{ flexShrink: 0 }}>{action}</div>}
      </div>
      {children}
    </div>
  )
}

// ── Main Component ─────────────────────────────────────────────
export default function Admin({ user, onLogout, liveNotifs = [] }) {
  // u_is_admin = 1 이면 모두 '총관리자' 1종류이므로 등급별 탭 제한 없이 전체 탭 사용
  const adminLevel   = '총관리자'
  const allowedTabs  = ALL_TABS

  // 알림 벨 (일반 사용자 레이아웃과 동일한 NotificationModal 재사용)
  const [showNotif, setShowNotif]     = useState(false)
  const [notifAnchor, setNotifAnchor] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [showNotifList, setShowNotifList] = useState(false)
  const notifBtnRef = useRef(null)

  // 배지 - 마운트 시 접속 전에 쌓여있던 안읽음(신규 1:1 문의 등)을 로드하고,
  // 이후 SSE 알림이 도착할 때마다 서버 집계로 다시 조회한다
  // (알림은 SSE 발송 전에 DB 저장이 끝나므로 서버 집계가 항상 정확하고,
  //  dedup 재수신처럼 새 알림이 아닌 갱신에도 배지가 부풀지 않는다)
  useEffect(() => {
    notificationApi.getUnreadCount().then(setUnreadCount).catch(() => {})
  }, [liveNotifs])

  const [tab, setTab]           = useState(allowedTabs[0])
  const [users, setUsers]       = useState(INIT_USERS)
  const [auditLog, setAuditLog] = useState([])
  const [security, setSecurity]               = useState(INIT_SECURITY)
  const [pendingSecurity, setPendingSecurity] = useState(INIT_SECURITY)
  const [securityRows, setSecurityRows]       = useState([]) // 백엔드 원본 행 (ss_id 조회용)
  const [perms, setPerms]                     = useState(INIT_AUTHORITY)
  const [pendingPerms, setPendingPerms] = useState(INIT_AUTHORITY)
  const [permsChanged, setPermsChanged] = useState(false)

  // 권한(authority) 목록 — GET /admin/authority
  const loadAuthority = () => {
    adminApi.getAuthority()
      .then(res => {
        if (res.success && Array.isArray(res.data)) {
          setPerms(res.data)
          setPendingPerms(res.data)
        }
      })
      .catch(err => console.error('권한 목록 조회 실패', err))
  }
  useEffect(() => { loadAuthority() }, [])
  const [newIp, setNewIp]       = useState('')
  const [admins, setAdmins]     = useState([])

  // 보안 설정 — GET /admin/security (ss_id/ss_name/ss_val 행 배열 → 고정 필드 구조로 재구성)
  const loadSecurity = () => {
    adminApi.getSecuritySettings()
      .then(res => {
        if (!res.success || !Array.isArray(res.data)) return
        setSecurityRows(res.data)
        const next = { ...INIT_SECURITY, ipWhitelist: [] }
        res.data.forEach(row => {
          if (row.ss_name === 'IP_WHITELIST') {
            next.ipWhitelist.push({ ss_id: row.ss_id, value: row.ss_val })
            return
          }
          const key = Object.keys(SS_NAME_MAP).find(k => SS_NAME_MAP[k] === row.ss_name)
          if (!key) return
          next[key] = SS_BOOLEAN_KEYS.includes(key) ? row.ss_val === 'true' : Number(row.ss_val)
        })
        setSecurity(next)
        setPendingSecurity(next)
      })
      .catch(err => console.error('보안 설정 조회 실패', err))
  }
  useEffect(() => { loadSecurity() }, [])

  // 이용 약관 관리 (목록 + 상세 편집)
  const [terms, setTerms]                 = useState([])
  const [selectedTermId, setSelectedTermId] = useState(null)
  const [editingTerm, setEditingTerm]     = useState(false)
  const [termDraft, setTermDraft]         = useState(null)
  const EMPTY_NEW_TERM = { t_title: '', t_type: '', t_version: '1.0.0', t_context: '', t_req: 0 }
  const [addingTerm, setAddingTerm]       = useState(false)          // true면 약관 추가 입력 폼 표시
  const [newTermDraft, setNewTermDraft]   = useState(EMPTY_NEW_TERM)
  const [termReqOnly, setTermReqOnly]     = useState(false) // true면 필수 약관만 표시

  // 약관 목록 — GET /admin/terms
  const loadTerms = () => {
    adminApi.getTermsList()
      .then(res => {
        if (res.success && Array.isArray(res.data)) setTerms(res.data)
      })
      .catch(err => console.error('약관 목록 조회 실패', err))
  }
  useEffect(() => { loadTerms() }, [])

  // 사용자 목록 — 개인 상세 (기업 상세는 회사 관리 탭의 companyDetailName 뷰로 통합)
  const [selectedUserDetail, setSelectedUserDetail]       = useState(null)

  // Q&A 관리
  const [qnaList, setQnaList]         = useState([])
  const [selectedQna, setSelectedQna] = useState(null)
  const [qnaAnswerDraft, setQnaAnswerDraft] = useState('')
  const [qnaResultType, setQnaResultType]   = useState('answered')

  // Q&A AI 답변 초안 (FastAPI /qna/suggest-answer 프록시)
  const [aiDraft, setAiDraft]               = useState(null) // { draft, sources, modelName } | null
  const [aiDraftLoading, setAiDraftLoading] = useState(false)
  const [aiDraftError, setAiDraftError]     = useState('')
  const [useAiDraft, setUseAiDraft]         = useState(false)
  const [aiDraftSource, setAiDraftSource]   = useState('local') // 'local'(로컬 Qwen) | 'gemini'(gemini-2.5) — 드롭다운에서 선택 후 '확인'을 눌러야 요청

  // Q&A 목록 — GET /admin/qna
  const loadQnaList = () => {
    adminApi.getQnAList()
      .then(res => {
        if (res.success && Array.isArray(res.data)) setQnaList(res.data)
      })
      .catch(err => console.error('Q&A 목록 조회 실패', err))
  }
  useEffect(() => { loadQnaList() }, [])

  // 공지 전송
  const [notices, setNotices]             = useState([])
  const [noticeView, setNoticeView]       = useState('list') // 'list' | 'write'
  const [editingNoticeId, setEditingNoticeId] = useState(null)
  const [noticeForm, setNoticeForm]       = useState({ title: '', type: '공지', target: '전체', targetTags: [], content: '' })
  const [confirmDeleteNotice, setConfirmDeleteNotice] = useState(null)
  const [noticeTypeFilter, setNoticeTypeFilter] = useState('전체') // 공지 목록 필터: '전체' | '공지' | '메세지'
  const [confirmNoticeTop, setConfirmNoticeTop] = useState(null) // 상단 고정 토글 확인 중인 no_id
  const [selectedNoticeDetail, setSelectedNoticeDetail] = useState(null) // 상세보기 중인 no_id

  // 공지 목록 — GET /admin/notice
  const loadNotices = () => {
    adminApi.getNoticeList()
      .then(res => {
        if (res.success && Array.isArray(res.data)) setNotices(res.data)
      })
      .catch(err => console.error('공지 목록 조회 실패', err))
  }
  useEffect(() => { loadNotices() }, [])

  // Accordion sidebar
  const [openGroups, setOpenGroups] = useState(() => {
    const group = SIDEBAR_GROUPS.find(g => g.items.some(i => i.key === allowedTabs[0]))
    return group ? [group.key] : ['user-mgmt']
  })

  // Email notification toast
  const [emailNotif, setEmailNotif] = useState(null)

  // 실시간 시계
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  // 사용자 목록 — 시험용 API 연동 (GET /admin/users)
  const loadUsers = () => {
    adminApi.getUsers()
      .then(res => {
        if (res.success && Array.isArray(res.data)) {
          setUsers(res.data.map(mapUserFromApi))
        }
      })
      .catch(err => console.error('사용자 목록 조회 실패', err))
  }
  useEffect(() => { loadUsers() }, [])

  // 관리자 계정 목록 — GET /admin/admins
  const loadAdmins = () => {
    adminApi.getAdmins()
      .then(res => {
        if (res.success && Array.isArray(res.data)) {
          setAdmins(res.data.map(mapAdminFromApi))
        }
      })
      .catch(err => console.error('관리자 목록 조회 실패', err))
  }
  useEffect(() => { loadAdmins() }, [])

  // API 응답 토스트 — Spring DVO { success, message, data }
  const [apiToast, setApiToast] = useState(null)
  const showApiToast = (dvo) => {
    setApiToast(dvo)
    setTimeout(() => setApiToast(null), 3500)
  }

  // Users tab
  const [userSearch, setUserSearch]         = useState('')
  const [roleFilter, setRoleFilter]         = useState('전체')
  const [companyFilter, setCompanyFilter]   = useState('전체')
  // 사용자 목록 정렬: key(id/name/email) + dir(asc/desc) — 헤더 클릭 1회째 오름차순, 2회째 내림차순, 3회째 해제(기본 u_id 정렬로 복귀)
  const [userSort, setUserSort]             = useState({ key: null, dir: null })
  const toggleUserSort = (key) => {
    setUserSort(prev => {
      if (prev.key !== key) return { key, dir: 'asc' }
      if (prev.dir === 'asc') return { key, dir: 'desc' }
      return { key: null, dir: null }
    })
  }
  const [companySearch, setCompanySearch]   = useState('')
  const [showAddUser, setShowAddUser]       = useState(false)
  const [addingUser, setAddingUser]         = useState(false) // 추가 요청 진행 중 — 중복 클릭 방지
  const [newUser, setNewUser]               = useState({ name: '', email: '', password: '', role: '뷰어', tier: 'Basic', company: '개인', companyId: '', isPersonal: true, companyLocked: false, emailChecked: false, employeeNo: '', employeeNoChecked: false })
  const [editingRole, setEditingRole]       = useState(null)
  const [editingTier, setEditingTier]       = useState(null)
  const [confirmDelete, setConfirmDelete]   = useState(null)
  const [confirmLock, setConfirmLock]       = useState(null)

  // 회사 팝업 & 카메라 뷰
  const [companyPopup, setCompanyPopup] = useState(null) // { userId, companyName, userName, isPersonal }
  const [cameraView, setCameraView]     = useState(null) // { title, u_id?, employeeIds?, cameras[] }
  const [camRefreshKey, setCamRefreshKey] = useState(0)  // 증가 시 스트림 URL 변경 → 재연결
  const [camRefreshing, setCamRefreshing] = useState(false)
  const [adminRefreshing, setAdminRefreshing] = useState(false) // 헤더 전체 새로고침 진행 중

  // 카메라 뷰의 목록 재조회 — 개인(u_id 단건) / 회사(employeeIds 여러 건 합산) 모두 지원
  const reloadCameraView = (view) => {
    if (view?.u_id) {
      return adminApi.getUserCameras(view.u_id)
        .then(res => {
          if (res.success && Array.isArray(res.data)) setCameraView(v => v ? { ...v, cameras: res.data } : v)
        })
        .catch(err => console.error('카메라 목록 조회 실패', err))
    }
    if (view?.employeeIds?.length) {
      return Promise.all(view.employeeIds.map(id => adminApi.getUserCameras(id)))
        .then(resList => {
          const cameras = resList
            .filter(res => res.success && Array.isArray(res.data))
            .flatMap(res => res.data)
          setCameraView(v => v ? { ...v, cameras } : v)
        })
        .catch(err => console.error('카메라 목록 조회 실패', err))
    }
    return Promise.resolve()
  }

  // ERROR 카메라 [갱신] — 상태를 ONLINE으로 리셋 후 재조회 (Monitoring.jsx handleRetry와 동일)
  const handleCamRetry = (camId) => {
    cameraApi.setStatus(camId, true)
      .then(() => reloadCameraView(cameraView))
      .then(() => setCamRefreshKey(k => k + 1))
      .catch(() => {})
  }

  // 신호 3회 재확인 후에도 응답 없으면 ERROR로 전환 (Monitoring.jsx handleStreamFail과 동일)
  const handleCamStreamFail = (camId) => {
    cameraApi.markError(camId)
      .then(() => reloadCameraView(cameraView))
      .catch(() => {})
  }

  // 헤더 전체 갱신 — ERROR 카메라 일괄 리셋 후 재조회 (Monitoring.jsx handleRefresh와 동일)
  const handleCamRefreshAll = () => {
    if (camRefreshing || !cameraView) return
    setCamRefreshing(true)
    setCamRefreshKey(k => k + 1)
    const errorCams = cameraView.cameras.filter(c => c.status === 'ERROR')
    Promise.all(errorCams.map(c => cameraApi.setStatus(c.id, true).catch(() => {})))
      .then(() => reloadCameraView(cameraView))
      .finally(() => setTimeout(() => setCamRefreshing(false), 600))
  }

  // Companies tab
  const [companies, setCompanies]                       = useState([])
  const [showAddCompany, setShowAddCompany]             = useState(false)
  const [newCompany, setNewCompany]                     = useState({ cmp_name: '', cmp_business_number: '', cmp_email: '', cmp_password: '', plan: 'Basic', emailChecked: false, businessNumberChecked: false })
  const [confirmDeleteCompany, setConfirmDeleteCompany] = useState(null)
  const [confirmApproveCompany, setConfirmApproveCompany] = useState(false)
  const [confirmApproveCompanyId, setConfirmApproveCompanyId] = useState(null) // 회사 목록에서 승인 확인 중인 cmp_id
  const [companyDetailName, setCompanyDetailName]       = useState(null)
  const [editingCompanyPlan, setEditingCompanyPlan]     = useState(null)

  // Admins tab — 관리자 등급은 '총관리자' 1종류로 통합되어 등급 변경 기능 없음
  const [showAddAdmin, setShowAddAdmin] = useState(false)
  const [newAdmin, setNewAdmin] = useState({ name: '', email: '', password: '', emailChecked: false })
  const [confirmDeleteAdmin, setConfirmDeleteAdmin] = useState(null)

  // Login history tab
  const [loginHistory, setLoginHistory]   = useState([])
  const [historyFilter, setHistoryFilter] = useState('전체')

  const loadLoginHistory = () => {
    adminApi.getLoginHistory()
      .then(res => {
        if (res.success && Array.isArray(res.data)) setLoginHistory(res.data)
      })
      .catch(err => console.error('로그인 이력 조회 실패', err))
  }
  useEffect(() => { loadLoginHistory() }, [])

  // Audit log tab — 날짜별 / 타입별 필터
  const [auditDateFilter, setAuditDateFilter] = useState('전체')
  const [auditTypeFilter, setAuditTypeFilter] = useState('전체')

  const loadAuditLog = () => {
    adminApi.getAuditLog()
      .then(res => {
        if (res.success && Array.isArray(res.data)) setAuditLog(res.data)
      })
      .catch(err => console.error('감사 로그 조회 실패', err))
  }
  useEffect(() => { loadAuditLog() }, [])

  // Auto-expand group when tab changes
  useEffect(() => {
    const group = SIDEBAR_GROUPS.find(g => g.items.some(i => i.key === tab))
    if (group && !openGroups.includes(group.key)) {
      setOpenGroups(prev => [...prev, group.key])
    }
  }, [tab])

  // Computed
  const securityChanged  = JSON.stringify(pendingSecurity) !== JSON.stringify(security)
  const termsChanged     = editingTerm && JSON.stringify(termDraft) !== JSON.stringify(terms.find(t => t.t_id === selectedTermId))
  const qnaUnsaved       = selectedQna != null && qnaAnswerDraft !== (qnaList.find(x => x.qa_id === selectedQna)?.qa_answer || '')
  const noticeUnsaved    = noticeView === 'write' && (noticeForm.title.trim() !== '' || noticeForm.content.trim() !== '')
  const newTermUnsaved   = addingTerm && (newTermDraft.t_title.trim() !== '' || newTermDraft.t_context.trim() !== '')
  const hasUnsavedAdminChanges = securityChanged || termsChanged || permsChanged || qnaUnsaved || noticeUnsaved || newTermUnsaved

  // 탭을 닫거나 새로고침할 때 저장되지 않은 설정이 있으면 브라우저 기본 경고를 띄움
  useEffect(() => {
    if (!hasUnsavedAdminChanges) return
    const handler = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [hasUnsavedAdminChanges])

  // 저장되지 않은 설정이 있는 상태로 다른 탭으로 이동하려 하면 확인
  // 확인하면 변경사항 초기화 → 이후 이동 시 알람 없음
  const goToTab = (key) => {
    if (hasUnsavedAdminChanges) {
      if (!window.confirm('저장되지 않은 설정이 있습니다. 이동하시겠습니까?')) return
      if (securityChanged) setPendingSecurity(security)
      if (termsChanged) { setEditingTerm(false); setTermDraft(null) }
      if (permsChanged) { setPendingPerms(perms); setPermsChanged(false) }
      if (qnaUnsaved) { setSelectedQna(null); setQnaAnswerDraft(''); setQnaResultType('answered'); setAiDraft(null); setAiDraftError(''); setUseAiDraft(false) }
      if (noticeUnsaved) setNoticeView('list')
    }
    // 소주제 클릭 시 해당 탭의 초기 화면으로 이동 (필터도 초기화)
    if (key === 'users')     { setSelectedUserDetail(null); setUserSearch(''); setRoleFilter('전체'); setCompanyFilter('전체') }
    if (key === 'companies') { setCompanyDetailName(null); setCompanyPopup(null) }
    if (key === 'history')   { setHistoryFilter('전체') }
    if (key === 'audit')     { setAuditDateFilter('전체'); setAuditTypeFilter('전체') }
    if (key === 'qna')       { setSelectedQna(null); setQnaAnswerDraft(''); setQnaResultType('answered'); setAiDraft(null); setAiDraftError(''); setUseAiDraft(false) }
    if (key === 'notice')    setNoticeView('list')
    if (key === 'terms')     { setSelectedTermId(null); setEditingTerm(false); setTermDraft(null) }
    setShowNotifList(false)
    setTab(key)
  }

  const REFERENCE_NOW = new Date('2026-06-05')
  const lockedCount   = users.filter(u => u.locked).length
  const inactiveCount = users.filter(u => {
    const diff = (REFERENCE_NOW - new Date(u.lastLogin.replace(' ', 'T'))) / 86400000
    return diff > 7
  }).length

  // 회사 관리 KPI
  const companyLockedCount = companies.filter(c => c.cmp_status === 'SUSPENDED').length

  // 로그인 이력 KPI
  const pad2 = n => String(n).padStart(2, '0')
  const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
  const historyTodayCount   = loginHistory.filter(h => (h.lh_created_at || '').slice(0, 10) === todayStr).length
  const historySuccessCount = loginHistory.filter(h => h.lh_status === 'SUCCESS').length

  // 이용 약관 KPI
  const termsUnpublishedCount = terms.filter(t => !t.t_upload).length
  const termsRequiredCount    = terms.filter(t => !!t.t_req).length

  // Q&A KPI
  const qnaPendingCount = qnaList.filter(q => q.qa_result !== 'answered' && q.qa_result !== 'rejected').length

  // 공지/메세지 KPI
  const noticeOnlyList        = notices.filter(n => (n.no_type || '공지') === '공지')
  const noticeDraftCount      = noticeOnlyList.filter(n => !n.no_upload).length
  const messageCount          = notices.filter(n => n.no_type === '메세지').length

  // 관리자 계정 KPI
  const adminActiveCount = admins.filter(a => a.status === 'ACTIVE').length
  const adminInactiveCount = admins.filter(a => {
    const diff = (REFERENCE_NOW - new Date((a.lastLogin || '').replace(' ', 'T'))) / 86400000
    return diff > 7
  }).length

  const uniqueCompanies = ['전체', ...new Set(users.map(u => u.company))]

  const filteredUsers = users
    .filter(u => {
      const q = userSearch.toLowerCase()
      const matchQ = !q || u.name.includes(q) || u.email.toLowerCase().includes(q)
      const matchR = roleFilter === '전체' || u.role === roleFilter
      const matchC = companyFilter === '전체' || u.company === companyFilter
      return matchQ && matchR && matchC
    })
    .sort((a, b) => {
      // 탈퇴됨은 정렬 기준과 무관하게 항상 맨 아래
      const wa = a.status === 'WITHDRAWN' ? 1 : 0
      const wb = b.status === 'WITHDRAWN' ? 1 : 0
      if (wa !== wb) return wa - wb
      if (!userSort.key) return a.id - b.id // 기본: u_id 정렬
      const dir = userSort.dir === 'desc' ? -1 : 1
      let av = a[userSort.key]
      let bv = b[userSort.key]
      if (typeof av === 'string') { av = av.toLowerCase(); bv = (bv || '').toLowerCase() }
      if (av < bv) return -1 * dir
      if (av > bv) return 1 * dir
      return a.id - b.id
    })

  const filteredCompanies = companies
    .filter(c => c.cmp_name.toLowerCase().includes(companySearch.toLowerCase()))
    .sort((a, b) => (COMPANY_STATUS_ORDER[a.cmp_status] ?? 1) - (COMPANY_STATUS_ORDER[b.cmp_status] ?? 1))

  const filteredHistory = historyFilter === '전체'
    ? loginHistory
    : loginHistory.filter(h => h.lh_attempt_email === historyFilter)

  // Handlers
  const toggleGroup = (key) =>
    setOpenGroups(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])

  // 감사 로그는 이제 백엔드가 생성/수정/삭제 시점에 자동으로 기록하므로 프론트에서 직접 남기지 않음
  const toggleLock = (id) => {
    const u = users.find(x => x.id === id)
    if (u?.status === 'WITHDRAWN') return
    const willLock = !u?.locked
    adminApi.toggleUserLock(u.email)
      .then(res => {
        showApiToast(res)
        if (res.success) {
          loadUsers()
          if (willLock) {
            setEmailNotif({ name: u?.name, email: u?.email, auto: false })
            setTimeout(() => setEmailNotif(null), 4500)
          }
        }
      })
      .catch(err => {
        console.error('잠금 상태 변경 실패', err)
        showApiToast({ success: false, message: '잠금 상태 변경 중 오류가 발생했습니다.', data: null })
      })
  }

  const changeRole = (id, newRole) => {
    const u = users.find(x => x.id === id)
    adminApi.updateUserRole({ u_email: u.email, u_role: ROLE_KO_TO_EN[newRole] || newRole })
      .then(res => {
        showApiToast(res)
        if (res.success) loadUsers()
        setEditingRole(null)
      })
      .catch(err => {
        console.error('역할 변경 실패', err)
        showApiToast({ success: false, message: '역할 변경 중 오류가 발생했습니다.', data: null })
      })
  }

  // 개인 사용자 개별 플랜 변경 (회사 사원은 회사 플랜 변경으로 일괄 처리)
  const changeTier = (id, newTier) => {
    const u = users.find(x => x.id === id)
    if (u?.company !== '개인') {
      setEditingTier(null)
      showApiToast({ success: false, message: '회사 사원입니다. 회사 플랜을 변경해 사원 전체를 변경할 수 있습니다.', data: null })
      return
    }
    const u_plan = newTier.charAt(0).toUpperCase() + newTier.slice(1).toLowerCase()
    adminApi.updateUserPlan({ u_email: u.email, u_plan })
      .then(res => {
        showApiToast(res)
        if (res.success) loadUsers()
        setEditingTier(null)
      })
      .catch(err => {
        console.error('플랜 변경 실패', err)
        showApiToast({ success: false, message: '플랜 변경 중 오류가 발생했습니다.', data: null })
        setEditingTier(null)
      })
  }

  // 잠금 여부는 company.cmp_status(SUSPENDED)로 직접 판단 (isCompanyLocked 사용하지 않음)
  const companyEmployeesOf = (cmp_id) => users.filter(u => u.companyId === cmp_id && u.accountType === 'CORPORATE')
  // 회사 플랜은 company.cmp_plan을 그대로 표시 (미설정 시 Basic)
  const getCompanyPlan = (cmp_id) => {
    const plan = normalizePlan(companies.find(c => c.cmp_id === cmp_id)?.cmp_plan)
    return plan === 'NONE' ? 'Basic' : plan
  }

  const changeCompanyPlan = (cmp_id, newPlan) => {
    adminApi.changeCompanyPlan(cmp_id, newPlan)
      .then(res => {
        showApiToast(res)
        if (res.success) { loadCompanies(); loadUsers() }
        setEditingCompanyPlan(null)
      })
      .catch(err => {
        console.error('회사 플랜 변경 실패', err)
        showApiToast({ success: false, message: '회사 플랜 변경 중 오류가 발생했습니다.', data: null })
      })
  }

  const deleteUser = (id) => {
    const u = users.find(x => x.id === id)
    adminApi.deleteUser(u.email)
      .then(res => {
        showApiToast(res)
        if (res.success) loadUsers()
        setConfirmDelete(null)
      })
      .catch(err => {
        console.error('사용자 삭제 실패', err)
        showApiToast({ success: false, message: '사용자 삭제 중 오류가 발생했습니다.', data: null })
      })
  }

  // 회사 소속 사원들의 사원번호(u_employee_id)를 조회해 다음 번호(최댓값+1)를 자동 제안
  const suggestNextEmployeeNo = (cmp_id) => {
    if (!cmp_id) return
    adminApi.getCompanyUsers(cmp_id)
      .then(res => {
        if (!res.success || !Array.isArray(res.data)) return
        const nums = res.data.map(u => parseInt(u.u_employee_id, 10)).filter(n => !isNaN(n))
        const next = (nums.length ? Math.max(...nums) : 0) + 1
        setNewUser(p => ({ ...p, employeeNo: String(next), employeeNoChecked: false }))
      })
      .catch(err => console.error('사원번호 계산 실패', err))
  }

  // 사원번호 중복 확인 — 같은 회사 소속 사원 목록을 다시 조회해 동일 사원번호가 있는지 확인
  const checkEmployeeNoDup = () => {
    const cmp_id = Number(newUser.companyId)
    if (!cmp_id || !newUser.employeeNo.trim()) return
    adminApi.getCompanyUsers(cmp_id)
      .then(res => {
        if (!res.success || !Array.isArray(res.data)) {
          showApiToast({ success: false, message: '사원번호 중복 확인 중 오류가 발생했습니다.', data: null })
          return
        }
        const dup = res.data.some(u => String(u.u_employee_id) === newUser.employeeNo.trim())
        showApiToast({ success: !dup, message: dup ? '이미 사용 중인 사원번호입니다.' : '사용 가능한 사원번호입니다.', data: null })
        setNewUser(p => ({ ...p, employeeNoChecked: !dup }))
      })
      .catch(err => {
        console.error('사원번호 중복 확인 실패', err)
        showApiToast({ success: false, message: '사원번호 중복 확인 중 오류가 발생했습니다.', data: null })
      })
  }

  // 사용자 추가 폼 이메일 중복 확인 — DB(users.u_email)를 실제로 조회
  const checkUserEmailDup = () => {
    if (!newUser.email.trim()) return
    adminApi.checkUserEmail(newUser.email)
      .then(res => {
        showApiToast(res)
        setNewUser(p => ({ ...p, emailChecked: res.success }))
      })
      .catch(err => {
        console.error('이메일 중복 확인 실패', err)
        showApiToast({ success: false, message: '이메일 중복 확인 중 오류가 발생했습니다.', data: null })
      })
  }

  const addUser = () => {
    if (addingUser) return // 중복 클릭으로 동일 요청이 두 번 전송되는 것 방지
    if (!newUser.name.trim() || !newUser.email.trim()) return
    if (!newUser.emailChecked) return
    if (!newUser.isPersonal && !newUser.companyId) return
    if (!newUser.isPersonal && !newUser.employeeNoChecked) return
    const payload = {
      u_nickname: newUser.name,
      u_email: newUser.email,
      u_password: newUser.isPersonal ? newUser.password : '',
      u_role: ROLE_KO_TO_EN[newUser.role] || newUser.role,
      u_plan: newUser.tier,
      u_account_type: newUser.isPersonal ? 'PERSONAL' : 'CORPORATE',
      cmp_id: newUser.isPersonal ? 0 : Number(newUser.companyId),
      u_company: newUser.isPersonal ? null : newUser.company,
      u_employee_id: newUser.isPersonal ? null : newUser.employeeNo,
    }
    setAddingUser(true)
    adminApi.addUser(payload)
      .then(res => {
        showApiToast(res)
        if (res.success) {
          loadUsers()
          setNewUser({ name: '', email: '', password: '', role: '뷰어', tier: 'Basic', company: '개인', companyId: '', isPersonal: true, companyLocked: false, emailChecked: false, employeeNo: '', employeeNoChecked: false })
          setShowAddUser(false)
        } else {
          // 이메일 중복 등 실패 시 다시 중복 확인부터 하도록 초기화
          setNewUser(p => ({ ...p, emailChecked: false }))
        }
      })
      .catch(err => {
        console.error('사용자 추가 실패', err)
        showApiToast({ success: false, message: '사용자 추가 중 오류가 발생했습니다.', data: null })
        setNewUser(p => ({ ...p, emailChecked: false }))
      })
      .finally(() => setAddingUser(false))
  }

  const togglePerm = (role, id) => {
    const key = PERM_KEYS[id]
    setPendingPerms(prev => prev.map(a => a.au_role === role ? { ...a, [key]: a[key] ? 0 : 1 } : a))
    setPermsChanged(true)
  }

  const applyPerms = () => {
    adminApi.updateAuthority(pendingPerms)
      .then(res => {
        showApiToast(res)
        if (res.success) {
          loadAuthority()
          setPermsChanged(false)
        }
      })
      .catch(err => {
        console.error('권한 설정 저장 실패', err)
        showApiToast({ success: false, message: '권한 설정 저장 중 오류가 발생했습니다.', data: null })
      })
  }

  const resetPendingPerms = () => {
    setPendingPerms(perms)
    setPermsChanged(false)
  }

  // 회사 목록 — GET /admin/companies (cmp_id/cmp_name/cmp_business_number/cmp_email/cmp_status/cmp_plan/cmp_created_at)
  // cmp_status: PENDING(승인대기) / ACTIVE(활성) / SUSPENDED(잠금) / WITHDRAWN(비활성화)
  const loadCompanies = () => {
    adminApi.getCompanies()
      .then(res => {
        if (res.success && Array.isArray(res.data)) setCompanies(res.data)
      })
      .catch(err => console.error('회사 목록 조회 실패', err))
  }
  useEffect(() => { loadCompanies() }, [])

  // ── 회사 관리 (CompanyVO: cmp_id/cmp_name/cmp_business_number/cmp_email/cmp_password/cmp_status) ──
  // 회사 추가 폼 이메일/사업자번호 중복 확인 — DB(company.cmp_email / cmp_business_number)를 실제로 조회
  const checkCompanyEmailDup = () => {
    if (!newCompany.cmp_email.trim()) return
    adminApi.checkCompanyEmail(newCompany.cmp_email)
      .then(res => {
        showApiToast(res)
        setNewCompany(p => ({ ...p, emailChecked: res.success }))
      })
      .catch(err => {
        console.error('회사 이메일 중복 확인 실패', err)
        showApiToast({ success: false, message: '이메일 중복 확인 중 오류가 발생했습니다.', data: null })
      })
  }
  const checkCompanyBusinessNumberDup = () => {
    if (!newCompany.cmp_business_number.trim()) return
    adminApi.checkCompanyBusinessNumber(newCompany.cmp_business_number)
      .then(res => {
        showApiToast(res)
        setNewCompany(p => ({ ...p, businessNumberChecked: res.success }))
      })
      .catch(err => {
        console.error('사업자번호 중복 확인 실패', err)
        showApiToast({ success: false, message: '사업자번호 중복 확인 중 오류가 발생했습니다.', data: null })
      })
  }

  const addCompany = () => {
    if (!newCompany.cmp_name.trim() || !newCompany.cmp_email.trim()) return
    if (!newCompany.emailChecked || !newCompany.businessNumberChecked) return
    // cmp_plan을 함께 보내면 백엔드가 회사 생성 직후 해당 플랜을 상속한 임시 사원(사번 0)을 자동 생성함
    const payload = {
      cmp_name: newCompany.cmp_name,
      cmp_business_number: newCompany.cmp_business_number,
      cmp_email: newCompany.cmp_email,
      cmp_password: newCompany.cmp_password,
      cmp_plan: newCompany.plan,
    }
    adminApi.addCompany(payload)
      .then(res => {
        showApiToast(res)
        if (res.success) {
          loadCompanies()
          loadUsers() // 자동 생성된 임시 사원 반영
          setNewCompany({ cmp_name: '', cmp_business_number: '', cmp_email: '', cmp_password: '', plan: 'Basic', emailChecked: false, businessNumberChecked: false })
          setShowAddCompany(false)
        }
      })
      .catch(err => {
        console.error('회사 추가 실패', err)
        showApiToast({ success: false, message: '회사 추가 중 오류가 발생했습니다.', data: null })
      })
  }
  // 가입 승인 : cmp_status PENDING → ACTIVE
  const approveCompany = (cmp_id) => {
    adminApi.approveCompany(cmp_id)
      .then(res => {
        showApiToast(res)
        if (res.success) loadCompanies()
        setConfirmApproveCompany(false)
        setConfirmApproveCompanyId(null)
      })
      .catch(err => {
        console.error('회사 승인 실패', err)
        showApiToast({ success: false, message: '회사 승인 중 오류가 발생했습니다.', data: null })
      })
  }
  const deleteCompany = (cmp_id) => {
    adminApi.deleteCompany(cmp_id)
      .then(res => {
        showApiToast(res)
        if (res.success) loadCompanies()
        setConfirmDeleteCompany(null)
      })
      .catch(err => {
        console.error('회사 삭제 실패', err)
        showApiToast({ success: false, message: '회사 삭제 중 오류가 발생했습니다.', data: null })
      })
  }
  // 잠금 상태는 company.cmp_status(SUSPENDED)에 저장됨 — 토글 성공 시 회사/사용자 목록을 재조회해 실제 상태를 반영
  const toggleLockCompany = (cmp_id) => {
    adminApi.toggleCompanyLock(cmp_id)
      .then(res => {
        showApiToast(res)
        if (res.success) { loadCompanies(); loadUsers() }
      })
      .catch(err => {
        console.error('회사 잠금 상태 변경 실패', err)
        showApiToast({ success: false, message: '회사 잠금 상태 변경 중 오류가 발생했습니다.', data: null })
      })
  }

  // 관리자 추가 폼 이메일 중복 확인 — DB(users.u_email)를 실제로 조회
  const checkAdminEmailDup = () => {
    if (!newAdmin.email.trim()) return
    adminApi.checkUserEmail(newAdmin.email)
      .then(res => {
        showApiToast(res)
        setNewAdmin(p => ({ ...p, emailChecked: res.success }))
      })
      .catch(err => {
        console.error('이메일 중복 확인 실패', err)
        showApiToast({ success: false, message: '이메일 중복 확인 중 오류가 발생했습니다.', data: null })
      })
  }

  const addAdmin = () => {
    if (!newAdmin.name.trim() || !newAdmin.email.trim()) return
    if (!newAdmin.emailChecked) return
    const payload = { u_nickname: newAdmin.name, u_email: newAdmin.email, u_password: newAdmin.password, u_role: 'ADMIN' }
    adminApi.addAdmin(payload)
      .then(res => {
        showApiToast(res)
        if (res.success) {
          loadAdmins()
          setNewAdmin({ name: '', email: '', password: '', emailChecked: false })
          setShowAddAdmin(false)
        }
      })
      .catch(err => {
        console.error('관리자 추가 실패', err)
        showApiToast({ success: false, message: '관리자 추가 중 오류가 발생했습니다.', data: null })
      })
  }

  const deleteAdmin = (id) => {
    const a = admins.find(x => x.id === id)
    adminApi.deleteAdmin(a.email)
      .then(res => {
        showApiToast(res)
        if (res.success) loadAdmins()
        setConfirmDeleteAdmin(null)
      })
      .catch(err => {
        console.error('관리자 삭제 실패', err)
        showApiToast({ success: false, message: '관리자 삭제 중 오류가 발생했습니다.', data: null })
      })
  }

  const applySecurity = () => {
    const requests = []

    Object.entries(SS_NAME_MAP).forEach(([key, ss_name]) => {
      if (pendingSecurity[key] === security[key]) return
      const row = securityRows.find(r => r.ss_name === ss_name)
      if (row) requests.push(adminApi.updateSecuritySetting({ ss_id: row.ss_id, ss_val: String(pendingSecurity[key]) }))
    })

    const origIds = securityRows.filter(r => r.ss_name === 'IP_WHITELIST').map(r => r.ss_id)
    const pendingIds = pendingSecurity.ipWhitelist.filter(ip => ip.ss_id != null).map(ip => ip.ss_id)
    origIds.filter(id => !pendingIds.includes(id)).forEach(id => requests.push(adminApi.deleteSecuritySetting(id)))
    pendingSecurity.ipWhitelist.filter(ip => ip.ss_id == null).forEach(ip =>
      requests.push(adminApi.addSecuritySetting({ ss_name: 'IP_WHITELIST', ss_val: ip.value })))

    if (requests.length === 0) return

    Promise.all(requests)
      .then(() => {
        showApiToast({ success: true, message: '보안 설정이 저장되었습니다.', data: null })
        loadSecurity()
      })
      .catch(err => {
        console.error('보안 설정 저장 실패', err)
        showApiToast({ success: false, message: '보안 설정 저장 중 오류가 발생했습니다.', data: null })
      })
  }

  const resetPendingSecurity = () => setPendingSecurity(security)

  // ── 이용 약관 관리 ──
  const openTerm = (id) => { setSelectedTermId(id); setEditingTerm(false); setTermDraft(null) }
  const backToTermList = () => {
    if (editingTerm && termsChanged && !window.confirm('저장되지 않은 설정이 있습니다. 이동하시겠습니까?')) return
    setSelectedTermId(null); setEditingTerm(false); setTermDraft(null)
  }
  const startEditTerm = () => {
    setTermDraft(terms.find(t => t.t_id === selectedTermId))
    setEditingTerm(true)
  }
  const applyTerm = () => {
    adminApi.updateTerm(termDraft)
      .then(res => {
        showApiToast(res)
        if (res.success) {
          loadTerms()
          setEditingTerm(false)
          setTermDraft(null)
        }
      })
      .catch(err => {
        console.error('약관 수정 실패', err)
        showApiToast({ success: false, message: '약관 수정 중 오류가 발생했습니다.', data: null })
      })
  }
  const cancelEditTerm = () => { setEditingTerm(false); setTermDraft(null) }
  const openAddTerm = () => { setNewTermDraft(EMPTY_NEW_TERM); setAddingTerm(true) }
  const cancelAddTerm = () => {
    if ((newTermDraft.t_title.trim() || newTermDraft.t_context.trim()) &&
        !window.confirm('작성 중인 약관이 있습니다. 목록으로 이동하시겠습니까?')) return
    setAddingTerm(false)
    setNewTermDraft(EMPTY_NEW_TERM)
  }
  // 저장(게시)=t_upload true / 임시저장(미게시)=false
  const saveNewTerm = (t_upload) => {
    if (!newTermDraft.t_title.trim() || !newTermDraft.t_type.trim()) {
      showApiToast({ success: false, message: '약관 제목과 약관 타입을 모두 입력하세요.', data: null })
      return
    }
    adminApi.addTerm({ ...newTermDraft, t_title: newTermDraft.t_title.trim(), t_type: newTermDraft.t_type.trim(), t_upload })
      .then(res => {
        showApiToast(res)
        if (res.success) {
          loadTerms()
          setAddingTerm(false)
          setNewTermDraft(EMPTY_NEW_TERM)
        }
      })
      .catch(err => {
        console.error('약관 추가 실패', err)
        showApiToast({ success: false, message: '약관 추가 중 오류가 발생했습니다.', data: null })
      })
  }
  const publishTerm = (t_id) => {
    adminApi.publishTerm(t_id)
      .then(res => {
        showApiToast(res)
        if (res.success) loadTerms()
      })
      .catch(err => {
        console.error('약관 게시 실패', err)
        showApiToast({ success: false, message: '약관 게시 중 오류가 발생했습니다.', data: null })
      })
  }

  // ── Q&A 관리 ──
  // 로컬 모델은 서버 환경에 따라 응답이 매우 느릴 수 있어(5분 이상) 문의를 열 때 자동 조회하지 않고,
  // 관리자가 모델을 선택한 뒤 '확인'을 눌렀을 때만 요청한다.
  const openQna = (id) => {
    const q = qnaList.find(x => x.qa_id === id)
    setSelectedQna(id)
    setQnaAnswerDraft(q?.qa_answer || '')
    setQnaResultType(q?.qa_result === 'rejected' ? 'rejected' : 'answered')

    setAiDraft(null)
    setAiDraftError('')
    setUseAiDraft(false)
    setAiDraftSource('local')
    setAiDraftLoading(false)
  }
  const backToQnaList = () => {
    setSelectedQna(null); setQnaAnswerDraft(''); setQnaResultType('answered')
    setAiDraft(null); setAiDraftError(''); setUseAiDraft(false); setAiDraftLoading(false); setAiDraftSource('local')
  }
  const toggleUseAiDraft = () => {
    const next = !useAiDraft
    setUseAiDraft(next)
    if (next && aiDraft?.draft) setQnaAnswerDraft(aiDraft.draft)
  }
  // '확인' 클릭 시에만 선택된 모델(aiDraftSource)로 AI 초안을 요청
  const requestAiDraft = () => {
    if (selectedQna == null) return
    setAiDraft(null)
    setAiDraftError('')
    setAiDraftLoading(true)
    adminApi.getQnAAiDraft(selectedQna, aiDraftSource)
      .then(res => {
        if (res.success && res.data) {
          setAiDraft(res.data)
          if (useAiDraft) setQnaAnswerDraft(res.data.draft)
        } else {
          setAiDraftError(res.message || 'AI 답변 초안 생성에 실패했습니다.')
        }
      })
      .catch(() => setAiDraftError('AI 답변 초안 생성에 실패했습니다.'))
      .finally(() => setAiDraftLoading(false))
  }
  const saveQnaAnswer = () => {
    adminApi.saveQnAAnswer({ qa_id: selectedQna, qa_answer: qnaAnswerDraft, qa_result: qnaResultType })
      .then(res => {
        showApiToast(res)
        if (res.success) {
          loadQnaList()
          backToQnaList()
        }
      })
      .catch(err => {
        console.error('Q&A 답변 저장 실패', err)
        showApiToast({ success: false, message: 'Q&A 답변 저장 중 오류가 발생했습니다.', data: null })
      })
  }

  // ── 공지/메세지 전송 ──
  // 공지: 대상 지정 불가(전체 고정) / 메세지: 대상(전체·기업·개인) 지정 가능, 대상별로 DB에 각각 저장
  const startWriteNotice = () => { setEditingNoticeId(null); setNoticeForm({ title: '', type: '공지', target: '전체', targetTags: [], content: '' }); setNoticeView('write') }
  // 초안의 no_name/u_email을 태그 키(이메일)로 복원 — 기업: 회사명 → cmp_email 매핑, 개인: 저장된 수신 이메일 그대로
  const restoreDraftTags = (n) => {
    const split = (s) => (s ? s.split(',').map(v => v.trim()).filter(Boolean) : [])
    if (n.no_target === '기업') {
      return [...new Set(split(n.no_name).map(name => companies.find(c => c.cmp_name === name)?.cmp_email).filter(Boolean))]
    }
    if (n.no_target === '개인') return [...new Set(split(n.u_email))]
    return []
  }
  const openNoticeDraft = (n) => {
    // 메세지는 저장(메일 전송) 후에는 수정할 수 없음
    if (n.no_type === '메세지' && !!n.no_upload) {
      showApiToast({ success: false, message: '이미 전송된 메세지는 수정할 수 없습니다.', data: null })
      return
    }
    setEditingNoticeId(n.no_id)
    setNoticeForm({
      title:       n.no_title   || '',
      type:        n.no_type    || '공지',
      target:      n.no_target  || '전체',
      targetTags:  restoreDraftTags(n),
      content:     n.no_context || '',
    })
    setNoticeView('write')
  }
  // 공지 타입 전환 시 대상 설정 불가 → 전체로 고정
  const changeNoticeType = (type) => {
    setNoticeForm(p => ({ ...p, type, target: '전체', targetTags: [] }))
  }
  // 메세지 대상 태그(이메일 키)를 이름(no_name)/실제 이메일(u_email) 쌍으로 변환 — 탈퇴(WITHDRAWN) 계정은 수신 대상에서 제외
  // 태그 키는 동명이인/동명 회사 구분을 위해 이름이 아니라 이메일(개인: u_email, 기업: cmp_email)을 사용
  // 개인: 본인 1건 / 기업: 해당 회사 소속 관리자(role === '관리자', 화면 표시 기준 — u.role은 mapUserFromApi에서 이미 한글로 변환됨) 중
  //       탈퇴하지 않은 계정 각각에게 1건씩 fan-out (no_name은 회사명 그대로 유지, u_email만 관리자별로 달라짐)
  const resolveTargets = (target, tags) => {
    if (target === '기업') {
      return tags.flatMap(cmpEmail => {
        const cmp = companies.find(c => c.cmp_email === cmpEmail)
        if (!cmp) return []
        return users
          .filter(u => u.companyId === cmp.cmp_id && u.role === '관리자' && u.status !== 'WITHDRAWN')
          .map(u => ({ no_name: cmp.cmp_name, u_email: u.email }))
      }).filter(t => t.u_email)
    }
    return tags
      .map(email => {
        const u = users.find(x => x.email === email && x.status !== 'WITHDRAWN')
        return u ? { no_name: u.name, u_email: u.email } : null
      })
      .filter(Boolean)
  }
  // 임시저장(no_upload=0 고정): 신규 글은 INSERT(addNotice), 기존 글 재저장은 UPDATE(saveNotice)
  const saveNoticeDraft = () => {
    if (!noticeForm.title.trim()) return
    const targets = noticeForm.target === '전체' ? [] : resolveTargets(noticeForm.target, noticeForm.targetTags)
    const payload = {
      no_title: noticeForm.title, no_type: noticeForm.type, no_target: noticeForm.target,
      no_name:  targets.map(t => t.no_name).join(',') || null,
      u_email:  targets.map(t => t.u_email).join(',') || null,
      no_context: noticeForm.content,
      no_chk: false, no_top: false,
    }
    const req = editingNoticeId
      ? adminApi.saveNotice({ ...payload, no_id: editingNoticeId })
      : adminApi.addNotice({ ...payload, no_upload: false })
    req.then(res => {
        showApiToast(res)
        if (res.success) {
          loadNotices()
          setNoticeView('list')
        }
      })
      .catch(err => {
        console.error('공지 임시저장 실패', err)
        showApiToast({ success: false, message: '공지 임시저장 중 오류가 발생했습니다.', data: null })
      })
  }
  // 게시(no_upload=1 고정)
  // 공지: 기존처럼 단일 행 INSERT(신규)/UPDATE(기존 초안 게시)
  // 메세지: 실제 메일 발송 없이 게시(저장) 시점에 대상별로 별도 행을 INSERT, u_email에 실제 수신 대상 이메일을 저장(개인: 본인 / 기업: 관리자 각자)
  //         기존 초안에서 게시하는 경우 초안 행은 삭제하고 대상별 행으로 대체 — 게시된 메세지는 이후 수정 불가(openNoticeDraft 참고)
  const publishNotice = () => {
    if (!noticeForm.title.trim()) return
    const payload = {
      no_title: noticeForm.title, no_type: noticeForm.type, no_target: noticeForm.target,
      no_context: noticeForm.content, no_chk: false, no_top: false,
    }

    if (noticeForm.type !== '메세지') {
      const targets = noticeForm.target === '전체' ? [] : resolveTargets(noticeForm.target, noticeForm.targetTags)
      const noNameEmail = { no_name: targets.map(t => t.no_name).join(',') || null, u_email: targets.map(t => t.u_email).join(',') || null }
      const req = editingNoticeId
        ? adminApi.updateNotice({ ...payload, no_id: editingNoticeId, ...noNameEmail })
        : adminApi.addNotice({ ...payload, ...noNameEmail, no_upload: true })
      req.then(res => {
          showApiToast(res)
          if (res.success) { loadNotices(); setNoticeView('list') }
        })
        .catch(err => {
          console.error('공지 등록 실패', err)
          showApiToast({ success: false, message: '공지 등록 중 오류가 발생했습니다.', data: null })
        })
      return
    }

    const targets = noticeForm.target === '전체' ? [{ no_name: null, u_email: null }] : resolveTargets(noticeForm.target, noticeForm.targetTags)
    if (targets.length === 0) { showApiToast({ success: false, message: '메세지 대상을 선택해주세요.', data: null }); return }

    const insertAll = () => Promise.all(targets.map(t => adminApi.addNotice({ ...payload, no_name: t.no_name, u_email: t.u_email, no_upload: true })))
    const req = editingNoticeId
      ? adminApi.deleteNotice(editingNoticeId).then(insertAll)
      : insertAll()

    req.then(results => {
        const failed = results.find(r => !r.success)
        showApiToast(failed || results[0])
        if (!failed) { loadNotices(); setNoticeView('list') }
      })
      .catch(err => {
        console.error('메세지 전송 실패', err)
        showApiToast({ success: false, message: '메세지 전송 중 오류가 발생했습니다.', data: null })
      })
  }
  const deleteNotice = (id) => {
    adminApi.deleteNotice(id)
      .then(res => {
        showApiToast(res)
        if (res.success) loadNotices()
        setConfirmDeleteNotice(null)
      })
      .catch(err => {
        console.error('공지 삭제 실패', err)
        showApiToast({ success: false, message: '공지 삭제 중 오류가 발생했습니다.', data: null })
      })
  }
  // 공지 상단 고정 토글(공지 타입 한정) — no_top만 반전. 전용 API를 써서 no_editreg 등 다른 필드는 건드리지 않음(목록의 '*수정됨' 오표시 방지)
  const toggleNoticeTop = (n) => {
    adminApi.toggleNoticeTop(n.no_id, !n.no_top)
      .then(res => {
        showApiToast(res)
        if (res.success) loadNotices()
        setConfirmNoticeTop(null)
      })
      .catch(err => {
        console.error('공지 상단 고정 변경 실패', err)
        showApiToast({ success: false, message: '상단 고정 설정 중 오류가 발생했습니다.', data: null })
      })
  }

  const toggleNoticeTag = (tag) => {
    setNoticeForm(p => ({
      ...p,
      targetTags: p.targetTags.includes(tag) ? p.targetTags.filter(t => t !== tag) : [...p.targetTags, tag],
    }))
  }

  // Styles
  const S = {
    page:     { height: '100vh', overflow: 'hidden', background: '#060e1a', display: 'flex', flexDirection: 'column', fontFamily: 'inherit', color: '#ffffff' },
    header:   { padding: '0 20px', height: 56, background: '#0a1628', borderBottom: '1px solid #1e2d3d', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, minWidth: 0 },
    body:     { display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' },
    sidebar:  { width: 220, minWidth: 180, background: '#0a1628', borderRight: '1px solid #1e2d3d', display: 'flex', flexDirection: 'column', padding: '12px 8px', gap: 1, flexShrink: 0, overflowY: 'auto' },
    main:     { flex: 1, minWidth: 0, padding: '16px 18px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 },
    table:    { width: '100%', borderCollapse: 'collapse' },
    input:    { background: '#060e1a', border: '1px solid #1e2d3d', borderRadius: 8, padding: '7px 12px', fontSize: 12, color: '#ffffff', outline: 'none', fontFamily: 'inherit' },
    btn:      { background: 'rgba(0,212,255,0.07)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 8, padding: '6px 14px', fontSize: 12, color: '#00d4ff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 },
    redBtn:   { background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, padding: '6px 14px', fontSize: 12, color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 },
    iconBtn:  { background: 'rgba(255,255,255,0.04)', border: '1px solid #1e2d3d', borderRadius: 6, width: 28, height: 28, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
    kpiGrid:  { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10 },
    overlay:  { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
    modal:    { background: '#0f1923', border: '1px solid #1e2d3d', borderRadius: 16, padding: 24, width: '100%', maxWidth: 440, maxHeight: 'calc(100vh - 60px)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 },
  }

  // 상단 KPI 카드 — 탭별로 다른 지표 표시
  const KPI = (() => {
    switch (tab) {
      case 'companies':
        return [
          { label: '회사 수',        value: `${companies.length}개`,    color: '#8b5cf6', Icon: Building2 },
          { label: '잠금 회사 계정', value: `${companyLockedCount}개`,  color: '#ef4444', Icon: Lock       },
        ]
      case 'history':
        return [
          { label: '이력 갯수',        value: `${loginHistory.length}건`, color: '#00d4ff', Icon: Clock       },
          { label: '오늘 로그인 횟수', value: `${historyTodayCount}회`,   color: '#8b5cf6', Icon: Activity    },
          { label: '총 로그인 성공',   value: `${historySuccessCount}건`, color: '#10b981', Icon: CheckCircle },
        ]
      case 'audit':
        return [
          { label: '총 감사로그 갯수', value: `${auditLog.length}건`, color: '#f59e0b', Icon: Activity },
        ]
      case 'terms':
        return [
          { label: '약관 갯수',   value: `${terms.length}개`,          color: '#00d4ff', Icon: FileText      },
          { label: '미개시 약관', value: `${termsUnpublishedCount}개`, color: '#94a3b8', Icon: XCircle       },
          { label: '필수 약관',   value: `${termsRequiredCount}개`,    color: '#ef4444', Icon: AlertTriangle },
        ]
      case 'qna':
        return [
          { label: '총 QnA',   value: `${qnaList.length}건`,  color: '#00d4ff', Icon: MessageCircle },
          { label: '답변 대기', value: `${qnaPendingCount}건`, color: '#f59e0b', Icon: Clock          },
        ]
      case 'notice':
        return [
          { label: '총 공지',       value: `${noticeOnlyList.length}건`, color: '#00d4ff', Icon: Megaphone },
          { label: '임시저장 공지', value: `${noticeDraftCount}건`,      color: '#94a3b8', Icon: FileText  },
          { label: '총 메세지',     value: `${messageCount}건`,          color: '#8b5cf6', Icon: Mail      },
        ]
      case 'admins':
        return [
          { label: '총 관리자 계정',     value: `${admins.length}명`,       color: '#ef4444', Icon: ShieldAlert  },
          { label: '활성화된 관리자',    value: `${adminActiveCount}명`,    color: '#10b981', Icon: CheckCircle  },
          { label: '7일 미접속 관리자',  value: `${adminInactiveCount}명`,  color: '#f59e0b', Icon: Clock        },
        ]
      default:
        return [
          { label: '전체 사용자', value: users.length,        color: '#00d4ff', Icon: Users },
          { label: '잠금 계정',   value: `${lockedCount}개`,  color: '#ef4444', Icon: Lock  },
          { label: '7일 미접속', value: `${inactiveCount}명`, color: '#f59e0b', Icon: Clock },
        ]
    }
  })()

  // 허용된 탭만 포함된 그룹 목록
  const visibleGroups = SIDEBAR_GROUPS.map(g => ({
    ...g,
    items: g.items.filter(item => allowedTabs.includes(item.key)),
  })).filter(g => g.items.length > 0)

  // 헤더 새로고침 — 어드민 페이지에서 쓰는 데이터 전체 재조회
  const handleAdminRefresh = () => {
    if (adminRefreshing) return
    setAdminRefreshing(true)
    loadUsers()
    loadAdmins()
    loadCompanies()
    loadAuthority()
    loadSecurity()
    loadTerms()
    loadQnaList()
    loadNotices()
    loadLoginHistory()
    loadAuditLog()
    setTimeout(() => setAdminRefreshing(false), 600)
  }

  return (
    <div style={S.page}>

      {/* ── 헤더 ── */}
      <header style={S.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ShieldAlert size={16} color="#ef4444" />
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#ffffff', fontFamily: 'Rajdhani', letterSpacing: 0.5 }}>SmartEye Admin Panel</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: 10, color: '#e2e8f0', letterSpacing: 1.5, textTransform: 'uppercase' }}>{user?.name || 'Administrator'}</div>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <div className="header-time">
            <span className="date-str">{now.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' })}</span>
            <span className="time-str">{now.toLocaleTimeString('ko-KR', { hour12: false })}</span>
          </div>
          <button
            title="전체 새로고침"
            onClick={handleAdminRefresh}
            disabled={adminRefreshing}
            style={{ width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.04)', border: '1px solid #1e2d3d', borderRadius: 7, color: adminRefreshing ? '#00d4ff' : '#e2e8f0', cursor: 'pointer' }}
          >
            <RefreshCw size={14} className={adminRefreshing ? 'spin' : ''} />
          </button>
          <button
            ref={notifBtnRef}
            className="icon-btn notif"
            onClick={() => {
              const rect = notifBtnRef.current?.getBoundingClientRect()
              setNotifAnchor(rect)
              setShowNotif(v => !v)
            }}
          >
            <Bell size={16} />
            {unreadCount > 0 && <span className="badge">{unreadCount}</span>}
          </button>
          <button style={S.redBtn} onClick={onLogout}>
            <LogOut size={12} /> 로그아웃
          </button>
        </div>
      </header>

      <NotificationModal
        isOpen={showNotif}
        anchorRect={notifAnchor}
        onClose={() => setShowNotif(false)}
        onUnreadCountChange={setUnreadCount}
        liveNotifs={liveNotifs}
        showCategories={false}
        showSettingsButton={false}
        showDetail={false}
        onNavigateList={() => setShowNotifList(true)}
      />

      {/* ── 바디 ── */}
      <div style={S.body}>

        {/* ── 아코디언 사이드바 ── */}
        <aside style={S.sidebar}>
          <div style={{ fontSize: 9, color: '#cbd5e1', letterSpacing: 1.5, padding: '2px 8px 10px', textTransform: 'uppercase', fontWeight: 700 }}>관리 메뉴</div>

          {visibleGroups.map(group => {
            const isOpen = openGroups.includes(group.key)
            const hasActive = group.items.some(i => i.key === tab)
            return (
              <div key={group.key} style={{ marginBottom: 2 }}>
                {/* 그룹 헤더 */}
                <button
                  onClick={() => toggleGroup(group.key)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    width: '100%', padding: '8px 10px', borderRadius: 8,
                    background: isOpen ? 'rgba(239,68,68,0.05)' : 'transparent',
                    borderTop: '1px solid transparent', borderRight: '1px solid transparent',
                    borderBottom: '1px solid transparent',
                    borderLeft: isOpen ? '3px solid rgba(220,38,38,0.6)' : '3px solid rgba(255,255,255,0.1)',
                    color: isOpen ? '#dc2626' : '#ffffff',
                    cursor: 'pointer', fontSize: 10.5, fontWeight: 700,
                    letterSpacing: 0.7, textTransform: 'uppercase', transition: 'all 0.15s',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <group.Icon size={12} />
                    {group.label}
                  </div>
                  <ChevronDown
                    size={11}
                    color={isOpen ? '#dc2626' : '#ffffff'}
                    style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }}
                  />
                </button>

                {/* 서브 메뉴 */}
                {isOpen && (
                  <div style={{ paddingLeft: 10, display: 'flex', flexDirection: 'column', gap: 1, marginTop: 2, marginBottom: 4 }}>
                    {group.items.map(item => (
                      <button
                        key={item.key}
                        onClick={() => goToTab(item.key)}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 8,
                          padding: '7px 10px', borderRadius: 7,
                          border: tab === item.key ? '1px solid rgba(239,68,68,0.25)' : '1px solid transparent',
                          background: tab === item.key ? 'rgba(239,68,68,0.07)' : 'transparent',
                          color: tab === item.key ? '#ef4444' : '#f1f5f9',
                          cursor: 'pointer', fontSize: 12,
                          fontWeight: tab === item.key ? 600 : 400,
                          transition: 'all 0.15s', textAlign: 'left',
                        }}
                      >
                        <item.Icon size={12} />
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}

          {/* 관리자 계정 (독립 메뉴) */}
          {allowedTabs.includes('admins') && (
            <>
              <div style={{ height: 1, background: 'rgba(239,68,68,0.15)', margin: '8px 2px' }} />
              <button
                onClick={() => goToTab('admins')}
                style={{
                  display: 'flex', alignItems: 'center', gap: 9, padding: '9px 10px', borderRadius: 8,
                  border: tab === 'admins' ? '1px solid rgba(239,68,68,0.3)' : '1px solid rgba(239,68,68,0.12)',
                  background: tab === 'admins' ? 'rgba(239,68,68,0.08)' : 'rgba(239,68,68,0.03)',
                  color: tab === 'admins' ? '#ef4444' : '#f1f5f9',
                  cursor: 'pointer', fontSize: 12, fontWeight: tab === 'admins' ? 600 : 400,
                  transition: 'all 0.15s', textAlign: 'left', width: '100%',
                }}
              >
                <ShieldAlert size={13} />
                관리자 계정
              </button>
            </>
          )}
        </aside>

        {/* ── 메인 ── */}
        <main style={showNotifList ? { flex: 1, minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' } : S.main}>
          {showNotifList ? (
            <AdminNotificationList onBack={() => setShowNotifList(false)} />
          ) : (
          <>

          {/* KPI */}
          <div style={S.kpiGrid}>
            {KPI.map(k => (
              <div key={k.label} style={{ background: '#0f1923', border: '1px solid #1e2d3d', borderRadius: 10, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: `${k.color}18`, border: `1px solid ${k.color}30`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <k.Icon size={15} color={k.color} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: k.color, fontFamily: 'Rajdhani', lineHeight: 1 }}>{k.value}</div>
                  <div style={{ fontSize: 10, color: '#e2e8f0', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{k.label}</div>
                </div>
              </div>
            ))}
          </div>

          {/* ════ 탭: 사용자 목록 ════ */}
          {tab === 'users' && (
            <Card title="사용자 목록" icon={Users}
              action={
                <button style={S.btn} onClick={() => { setNewUser({ name: '', email: '', password: '', role: '뷰어', tier: 'Basic', company: '개인', companyId: '', isPersonal: true, companyLocked: false, emailChecked: false, employeeNo: '', employeeNoChecked: false }); setShowAddUser(true) }}>
                  <UserPlus size={12} /> 사용자 추가
                </button>
              }
            >
              {/* 검색 + 역할 필터 */}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
                  <Search size={12} color="#cbd5e1" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <input style={{ ...S.input, width: '100%', paddingLeft: 30, boxSizing: 'border-box' }}
                    placeholder="이름, 이메일 검색…"
                    value={userSearch} onChange={e => setUserSearch(e.target.value)} />
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  {['전체', '관리자', '운영자', '뷰어'].map(r => (
                    <button key={r}
                      style={{ ...S.btn, background: roleFilter === r ? 'rgba(0,212,255,0.14)' : 'rgba(255,255,255,0.03)', borderColor: roleFilter === r ? 'rgba(0,212,255,0.4)' : '#1e2d3d', color: roleFilter === r ? '#00d4ff' : '#ffffff', padding: '6px 12px' }}
                      onClick={() => setRoleFilter(r)}>
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* 회사 필터 */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginRight: 4 }}>
                  <Building2 size={11} color="#cbd5e1" />
                  <span style={{ fontSize: 11, color: '#e2e8f0' }}>회사:</span>
                </div>
                {uniqueCompanies.map(c => (
                  <button key={c}
                    style={{
                      ...S.btn,
                      background: companyFilter === c ? 'rgba(139,92,246,0.14)' : 'rgba(255,255,255,0.03)',
                      borderColor: companyFilter === c ? 'rgba(139,92,246,0.4)' : '#1e2d3d',
                      color: companyFilter === c ? '#8b5cf6' : '#ffffff',
                      padding: '5px 10px', fontSize: 11,
                    }}
                    onClick={() => setCompanyFilter(c)}>
                    {c === '전체' ? '전체 회사' : c}
                  </button>
                ))}
              </div>

              {/* 테이블 */}
              <div style={{ overflowX: 'auto' }}>
                <table style={S.table}>
                  <thead>
                    <tr>
                      <Th onClick={() => toggleUserSort('id')}>No{userSort.key === 'id' ? (userSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Th>
                      <Th onClick={() => toggleUserSort('name')}>이름{userSort.key === 'name' ? (userSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Th>
                      <Th onClick={() => toggleUserSort('email')}>이메일{userSort.key === 'email' ? (userSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Th>
                      <Th>회사(클릭시 상세보기/카메라 보기)</Th><Th>역할</Th><Th>플랜</Th>
                      <Th>마지막 로그인</Th><Th>상태</Th><Th>잠금</Th><Th>관리</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map(u => (
                      <tr key={u.id} style={{ background: u.locked ? 'rgba(239,68,68,0.03)' : 'transparent', transition: 'background 0.15s' }}>
                        <Td style={{ color: '#e2e8f0', fontFamily: 'Share Tech Mono', fontSize: 11 }}>{u.id}</Td>
                        <Td style={{ color: u.status === 'WITHDRAWN' ? '#ef4444' : '#ffffff', fontWeight: 600 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {u.locked && <Lock size={10} color="#ef4444" />}
                            <span>{u.name}</span>
                          </div>
                        </Td>
                        <Td style={{ color: '#e2e8f0', fontSize: 11 }}>{u.email}</Td>
                        <Td>
                          <span
                            style={{ fontSize: 11, color: u.company === '개인' ? '#ffffff' : '#8b5cf6', display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}
                            onClick={() => setCompanyPopup({ userId: u.id, companyName: u.company, userName: u.name, isPersonal: u.company === '개인' })}
                            title="클릭하여 정보/카메라 보기"
                          >
                            {u.company !== '개인' && <Building2 size={10} color="#8b5cf6" />}
                            <span style={{ textDecoration: 'underline', textDecorationColor: u.company === '개인' ? 'rgba(226,232,240,0.3)' : 'rgba(139,92,246,0.4)' }}>{u.company}</span>
                          </span>
                        </Td>
                        <Td>
                          {editingRole === u.id ? (
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              {['관리자', '운영자', '뷰어'].map(r => (
                                <button key={r}
                                  style={{ fontSize: 10, padding: '3px 9px', borderRadius: 20, cursor: 'pointer', background: u.role === r ? ROLE_CFG[r].bg : 'transparent', border: `1px solid ${u.role === r ? ROLE_CFG[r].border : '#1e2d3d'}`, color: u.role === r ? ROLE_CFG[r].color : '#cbd5e1' }}
                                  onClick={() => changeRole(u.id, r)}>{r}</button>
                              ))}
                              <button style={S.iconBtn} onClick={() => setEditingRole(null)}><X size={11} color="#cbd5e1" /></button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }} onClick={() => { setEditingRole(u.id); setEditingTier(null) }} title="클릭하여 역할 변경">
                              <RoleBadge role={u.role} />
                              <ChevronDown size={10} color="#cbd5e1" />
                            </div>
                          )}
                        </Td>
                        <Td>
                          {editingTier === u.id ? (
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              {['Enterprise', 'Pro', 'Basic'].map(t => (
                                <button key={t}
                                  style={{ fontSize: 10, padding: '3px 9px', borderRadius: 20, cursor: 'pointer', background: u.tier === t ? TIER_CFG[t].bg : 'transparent', border: `1px solid ${u.tier === t ? TIER_CFG[t].color : '#1e2d3d'}`, color: u.tier === t ? TIER_CFG[t].color : '#cbd5e1' }}
                                  onClick={() => changeTier(u.id, t)}>{t}</button>
                              ))}
                              <button style={S.iconBtn} onClick={() => setEditingTier(null)}><X size={11} color="#cbd5e1" /></button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }} onClick={() => { setEditingTier(u.id); setEditingRole(null) }} title="클릭하여 플랜 변경">
                              <TierBadge tier={u.tier} />
                              <ChevronDown size={10} color="#cbd5e1" />
                            </div>
                          )}
                        </Td>
                        <Td style={{ fontSize: 10, color: '#e2e8f0', whiteSpace: 'nowrap' }}>{u.lastLogin}</Td>
                        <Td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: USER_STATUS_CFG[u.status]?.color || '#e2e8f0' }}>
                            <div style={{ width: 5, height: 5, borderRadius: '50%', background: USER_STATUS_CFG[u.status]?.color || '#e2e8f0' }} />
                            {USER_STATUS_CFG[u.status]?.label || u.status || '—'}
                          </div>
                        </Td>
                        <Td>
                          {confirmLock === u.id ? (
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              <span style={{ fontSize: 10, color: u.locked ? '#10b981' : '#ef4444' }}>{u.locked ? '해제?' : '잠금?'}</span>
                              <button style={{ ...(u.locked ? S.btn : S.redBtn), padding: '3px 8px', fontSize: 10 }} onClick={() => { toggleLock(u.id); setConfirmLock(null) }}>확인</button>
                              <button style={S.iconBtn} onClick={() => setConfirmLock(null)}><X size={11} color="#cbd5e1" /></button>
                            </div>
                          ) : (
                            <button
                              style={{ ...S.iconBtn, borderColor: u.locked ? 'rgba(239,68,68,0.3)' : '#1e2d3d', opacity: u.status === 'WITHDRAWN' ? 0.4 : 1, cursor: u.status === 'WITHDRAWN' ? 'not-allowed' : 'pointer' }}
                              onClick={() => setConfirmLock(u.id)}
                              disabled={u.status === 'WITHDRAWN'}
                              title={u.status === 'WITHDRAWN' ? '탈퇴된 계정' : (u.locked ? '잠금 해제' : '계정 잠금')}
                            >
                              {u.locked ? <Lock size={11} color="#ef4444" /> : <Unlock size={11} color="#cbd5e1" />}
                            </button>
                          )}
                        </Td>
                        <Td>
                          {confirmDelete === u.id ? (
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              <span style={{ fontSize: 10, color: '#ef4444' }}>삭제?</span>
                              <button style={{ ...S.redBtn, padding: '3px 8px', fontSize: 10 }} onClick={() => deleteUser(u.id)}>확인</button>
                              <button style={{ ...S.iconBtn }} onClick={() => setConfirmDelete(null)}><X size={11} color="#cbd5e1" /></button>
                            </div>
                          ) : (
                            <button
                              style={{ ...S.iconBtn, opacity: u.status === 'WITHDRAWN' ? 0.4 : 1, cursor: u.status === 'WITHDRAWN' ? 'not-allowed' : 'pointer' }}
                              onClick={() => setConfirmDelete(u.id)}
                              disabled={u.status === 'WITHDRAWN'}
                              title={u.status === 'WITHDRAWN' ? '탈퇴된 계정' : '삭제'}
                            >
                              <Trash2 size={11} color="#ef4444" />
                            </button>
                          )}
                        </Td>
                      </tr>
                    ))}
                    {filteredUsers.length === 0 && (
                      <tr><td colSpan={11} style={{ padding: '24px', textAlign: 'center', color: '#e2e8f0', fontSize: 12 }}>검색 결과가 없습니다.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── 사용자 추가 모달 ── */}
          {showAddUser && (
            <div style={S.overlay}>
              <div style={S.modal}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <UserPlus size={14} color="#00d4ff" />
                    <span style={{ fontSize: 14, fontWeight: 600, color: '#ffffff' }}>신규 사용자 추가</span>
                  </div>
                  <button style={S.iconBtn} onClick={() => setShowAddUser(false)}><X size={13} color="#cbd5e1" /></button>
                </div>
                {/* 회사 여부 — 맨 위에서 먼저 선택 */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                    <div style={{ fontSize: 11, color: '#e2e8f0' }}>
                      회사
                      {newUser.companyLocked && (
                        <span style={{ marginLeft: 6, fontSize: 10, color: '#8b5cf6', background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.25)', borderRadius: 4, padding: '1px 6px' }}>소속 고정</span>
                      )}
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#e2e8f0', cursor: newUser.companyLocked ? 'not-allowed' : 'pointer', opacity: newUser.companyLocked ? 0.5 : 1 }}>
                      <input
                        type="checkbox"
                        checked={newUser.isPersonal}
                        disabled={newUser.companyLocked}
                        onChange={e => {
                          const checked = e.target.checked
                          setNewUser(p => ({ ...p, isPersonal: checked, company: checked ? '개인' : '', companyId: checked ? '' : p.companyId, password: checked ? p.password : '', employeeNo: '', employeeNoChecked: false }))
                        }}
                      />
                      개인
                    </label>
                  </div>
                  <select
                    style={{ ...S.input, width: '100%', boxSizing: 'border-box', ...((newUser.isPersonal || newUser.companyLocked) ? { color: '#8b5cf6', border: '1px solid rgba(139,92,246,0.3)', cursor: 'not-allowed' } : {}) }}
                    value={newUser.isPersonal ? '' : newUser.companyId}
                    disabled={newUser.isPersonal || newUser.companyLocked}
                    onChange={e => {
                      const id = e.target.value
                      const name = companies.find(c => String(c.cmp_id) === id)?.cmp_name || ''
                      const tier = id ? getCompanyPlan(Number(id)) : 'Basic'
                      setNewUser(p => ({ ...p, companyId: id, company: name, tier }))
                      if (id) suggestNextEmployeeNo(Number(id))
                    }}
                  >
                    {newUser.isPersonal ? (
                      <option value="">개인</option>
                    ) : (
                      <>
                        <option value="" disabled>회사를 선택하세요</option>
                        {newUser.companyLocked && newUser.companyId && !companies.some(c => String(c.cmp_id) === newUser.companyId) && (
                          <option value={newUser.companyId}>{newUser.company}</option>
                        )}
                        {companies.map(c => (
                          <option key={c.cmp_id} value={c.cmp_id}>{c.cmp_name}</option>
                        ))}
                      </>
                    )}
                  </select>
                </div>
                {/* 이름 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>이름</div>
                  <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }}
                    placeholder="홍길동" value={newUser.name}
                    onChange={e => setNewUser(p => ({ ...p, name: e.target.value }))} />
                </div>
                {/* 이메일 + 중복 확인 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>이메일</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input style={{ ...S.input, flex: 1, opacity: newUser.emailChecked ? 0.6 : 1 }}
                      placeholder="user@company.com" value={newUser.email} disabled={newUser.emailChecked}
                      onChange={e => setNewUser(p => ({ ...p, email: e.target.value, emailChecked: false }))} />
                    <button
                      style={{ ...S.btn, whiteSpace: 'nowrap', background: newUser.emailChecked ? 'rgba(16,185,129,0.1)' : 'rgba(0,212,255,0.07)', borderColor: newUser.emailChecked ? 'rgba(16,185,129,0.4)' : 'rgba(0,212,255,0.2)', color: newUser.emailChecked ? '#10b981' : '#00d4ff' }}
                      onClick={checkUserEmailDup} disabled={!newUser.email.trim() || newUser.emailChecked}>
                      {newUser.emailChecked ? <CheckCircle size={12} /> : <Mail size={12} />}
                      {newUser.emailChecked ? '사용 가능' : '중복 확인'}
                    </button>
                  </div>
                </div>
                {/* 비밀번호 — 개인 계정만 입력 (회사 사원은 비밀번호 없이 생성) */}
                {newUser.isPersonal && (
                  <div>
                    <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>비밀번호</div>
                    <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }}
                      type="password" placeholder="초기 비밀번호 입력" value={newUser.password}
                      onChange={e => setNewUser(p => ({ ...p, password: e.target.value }))} />
                  </div>
                )}
                {/* 사원번호 + 중복 확인 — 회사 소속일 때만 노출 */}
                {!newUser.isPersonal && (
                  <div>
                    <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>사원번호</div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input style={{ ...S.input, flex: 1, opacity: newUser.employeeNoChecked ? 0.6 : 1 }}
                        placeholder="사원번호" value={newUser.employeeNo} disabled={newUser.employeeNoChecked}
                        onChange={e => setNewUser(p => ({ ...p, employeeNo: e.target.value, employeeNoChecked: false }))} />
                      <button
                        style={{ ...S.btn, whiteSpace: 'nowrap', background: newUser.employeeNoChecked ? 'rgba(16,185,129,0.1)' : 'rgba(0,212,255,0.07)', borderColor: newUser.employeeNoChecked ? 'rgba(16,185,129,0.4)' : 'rgba(0,212,255,0.2)', color: newUser.employeeNoChecked ? '#10b981' : '#00d4ff' }}
                        onClick={checkEmployeeNoDup} disabled={!newUser.companyId || !newUser.employeeNo.trim() || newUser.employeeNoChecked}>
                        {newUser.employeeNoChecked ? <CheckCircle size={12} /> : <Mail size={12} />}
                        {newUser.employeeNoChecked ? '사용 가능' : '중복 확인'}
                      </button>
                    </div>
                  </div>
                )}
                {(() => {
                  const locked = !newUser.isPersonal
                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div>
                        <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>역할</div>
                        <select style={{ ...S.input, width: '100%' }} value={newUser.role} onChange={e => setNewUser(p => ({ ...p, role: e.target.value }))}>
                          {['관리자','운영자','뷰어'].map(o => <option key={o}>{o}</option>)}
                        </select>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>
                          플랜
                          {locked && <span style={{ marginLeft: 6, fontSize: 10, color: '#8b5cf6', background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.25)', borderRadius: 4, padding: '1px 6px' }}>소속 고정</span>}
                        </div>
                        <select
                          style={{ ...S.input, width: '100%', ...(locked ? { color: '#8b5cf6', border: '1px solid rgba(139,92,246,0.3)', cursor: 'not-allowed' } : {}) }}
                          value={newUser.tier}
                          disabled={locked}
                          onChange={e => setNewUser(p => ({ ...p, tier: e.target.value }))}>
                          {['Basic','Pro','Enterprise'].map(o => <option key={o}>{o}</option>)}
                        </select>
                      </div>
                    </div>
                  )
                })()}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
                  <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#ffffff' }}
                    onClick={() => { setNewUser({ name: '', email: '', password: '', role: '뷰어', tier: 'Basic', company: '개인', companyId: '', isPersonal: true, companyLocked: false, emailChecked: false, employeeNo: '', employeeNoChecked: false }); setShowAddUser(false) }}>
                    취소
                  </button>
                  <button style={S.btn} onClick={addUser} disabled={!newUser.emailChecked || (!newUser.isPersonal && !newUser.employeeNoChecked) || addingUser}><Save size={12} /> 추가</button>
                </div>
              </div>
            </div>
          )}

          {/* ── 회사/개인 선택 팝업 ── */}
          {companyPopup && (() => {
            const u = users.find(x => x.id === companyPopup.userId)
            return (
              <div style={S.overlay} onClick={() => setCompanyPopup(null)}>
                <div style={{ ...S.modal, maxWidth: 260, gap: 10 }} onClick={e => e.stopPropagation()}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#ffffff' }}>
                      {companyPopup.isPersonal ? companyPopup.userName : companyPopup.companyName}
                    </span>
                    <button style={S.iconBtn} onClick={() => setCompanyPopup(null)}><X size={12} color="#cbd5e1" /></button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button
                      style={{ ...S.btn, justifyContent: 'center', padding: '10px 0', fontSize: 13 }}
                      onClick={() => {
                        setCompanyPopup(null)
                        if (companyPopup.isPersonal) {
                          setSelectedUserDetail(companyPopup.userId)
                        } else {
                          // 회사 상세보기는 회사 관리 탭의 상세 화면 하나로 통합
                          setCompanyDetailName(companyPopup.companyName)
                          setTab('companies')
                        }
                      }}
                    >
                      <Users size={13} /> 정보 보기
                    </button>
                    <button
                      style={{ ...S.btn, justifyContent: 'center', padding: '10px 0', fontSize: 13, background: 'rgba(139,92,246,0.07)', borderColor: 'rgba(139,92,246,0.2)', color: '#8b5cf6' }}
                      onClick={() => {
                        const title = companyPopup.userId ? companyPopup.userName : companyPopup.companyName
                        // 개인 사용자: 본인 u_id 하나로 조회 (GET /admin/users/{u_id}/cctv)
                        if (companyPopup.userId) {
                          const u_id = companyPopup.userId
                          setCompanyPopup(null)
                          setCameraView({ title, u_id, cameras: [] })
                          adminApi.getUserCameras(u_id)
                            .then(res => {
                              if (res.success && Array.isArray(res.data)) setCameraView({ title, u_id, cameras: res.data })
                            })
                            .catch(err => console.error('카메라 목록 조회 실패', err))
                          return
                        }
                        // 회사: 이미 로드된 users 목록에서 해당 회사 소속 사원 전체의 u_id를 모아
                        // 사용자별 카메라 조회(GET /admin/users/{u_id}/cctv)를 각각 호출한 뒤 합쳐서 표시
                        const cmp_id = companies.find(c => c.cmp_name === companyPopup.companyName)?.cmp_id
                        const employeeIds = companyEmployeesOf(cmp_id).map(u => u.id)
                        setCompanyPopup(null)
                        setCameraView({ title, employeeIds, cameras: [] })
                        Promise.all(employeeIds.map(id => adminApi.getUserCameras(id)))
                          .then(resList => {
                            const cameras = resList
                              .filter(res => res.success && Array.isArray(res.data))
                              .flatMap(res => res.data)
                            setCameraView({ title, employeeIds, cameras })
                          })
                          .catch(err => console.error('회사 카메라 목록 조회 실패', err))
                      }}
                    >
                      <Monitor size={13} /> 카메라 보기
                    </button>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* ── 개인 사용자 상세 모달 ── */}
          {selectedUserDetail && (() => {
            const u = users.find(x => x.id === selectedUserDetail)
            if (!u) return null
            const history = loginHistory.filter(h => h.lh_attempt_email === u.email)
            return (
              <div style={S.overlay} onClick={() => setSelectedUserDetail(null)}>
                <div style={S.modal} onClick={e => e.stopPropagation()}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Users size={14} color="#00d4ff" />
                      <span style={{ fontSize: 14, fontWeight: 600, color: '#ffffff' }}>사용자 상세 정보</span>
                    </div>
                    <button style={S.iconBtn} onClick={() => setSelectedUserDetail(null)}><X size={13} color="#cbd5e1" /></button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
                    {[
                      ['사용자 ID', u.id], ['이름', u.name], ['이메일', u.email],
                      ['회사', u.company], ['회사 ID', u.companyId || '—'],
                      ['역할', <RoleBadge role={u.role} />], ['플랜', <TierBadge tier={u.tier} />],
                      ['계정 상태', <span style={{ color: USER_STATUS_CFG[u.status]?.color }}>{USER_STATUS_CFG[u.status]?.label || u.status}</span>],
                      ['계정 유형', u.accountType],
                      ['이메일 인증', u.emailVerified ? '인증됨' : '미인증'],
                      ['소셜 로그인 ID', u.providerId || '—'],
                      ['프로필 이미지', u.profileImageUrl || '—'],
                      ...(u.employeeId ? [['사원번호', u.employeeId]] : []),
                      ['가입일', u.joinDate], ['마지막 로그인', u.lastLogin],
                      ['보안 레벨', u.max_security_level != null ? `Lv.${u.max_security_level}` : '—'],
                      ['로그인 실패 횟수', u.failedLogins],
                      ['잠금 만료 시각', u.lockedUntil || '—'],
                      ['수정일시', u.updatedAt || '—'], ['탈퇴일시', u.deletedAt || '—'],
                    ].map(([label, value]) => (
                      <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #1e2d3d' }}>
                        <span style={{ color: '#e2e8f0' }}>{label}</span>
                        <span style={{ color: '#ffffff' }}>{value}</span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 6 }}>최근 로그인 이력</div>
                    {history.length === 0 ? (
                      <div style={{ fontSize: 11, color: '#e2e8f0', padding: '8px 0' }}>이력이 없습니다.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {history.map(h => (
                          <div key={h.lh_id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#e2e8f0' }}>
                            <span>{h.lh_created_at}</span>
                            <span>{h.lh_login_type}</span>
                            <span>{h.lh_status}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })()}

          {/* ── 카메라 뷰 오버레이 (Monitoring.jsx 그리드 재사용 — 사이드바/카메라 추가 제외) ── */}
          {cameraView && (
            <div style={{ position: 'fixed', inset: 0, background: '#060e1a', zIndex: 9998, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              {/* 헤더 */}
              <div style={{ padding: '0 20px', height: 52, background: '#0a1628', borderBottom: '1px solid #1e2d3d', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Monitor size={15} color="#8b5cf6" />
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#ffffff' }}>{cameraView.title} — 카메라 모니터링</span>
                  <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, background: 'rgba(16,185,129,0.1)', color: '#10b981', border: '1px solid rgba(16,185,129,0.2)' }}>
                    온라인 {cameraView.cameras.filter(c => c.status === 'ONLINE').length} / 전체 {cameraView.cameras.length}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    title="카메라 연결 갱신"
                    onClick={handleCamRefreshAll}
                    disabled={camRefreshing}
                    style={{ width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.04)', border: '1px solid #1e2d3d', borderRadius: 7, color: camRefreshing ? '#00d4ff' : '#e2e8f0', cursor: 'pointer' }}
                  >
                    <RefreshCw size={14} className={camRefreshing ? 'spin' : ''} />
                  </button>
                  <button style={S.redBtn} onClick={() => setCameraView(null)}>
                    <ArrowLeft size={12} /> 돌아가기
                  </button>
                </div>
              </div>
              {/* 실시간 카메라 그리드 */}
              <div className="mon-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gridAutoRows: 220, padding: 18, overflowY: 'auto' }}>
                {cameraView.cameras.map((cam, i) => (
                  <AdminCameraFeed
                    key={cam.id}
                    cam={cam}
                    index={i}
                    refreshKey={camRefreshKey}
                    onRetry={handleCamRetry}
                    onStreamFail={handleCamStreamFail}
                  />
                ))}
                {cameraView.cameras.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: '#e2e8f0', padding: 40 }}>
                    <Monitor size={32} color="rgba(139,92,246,0.3)" />
                    <span style={{ fontSize: 13 }}>등록된 카메라가 없습니다</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ════ 탭: 권한 부여 ════ */}
          {tab === 'perms' && (
            <>
              <Card title="역할별 권한 설정" icon={Key} iconColor="#8b5cf6"
                action={
                  <div style={{ display: 'flex', gap: 8 }}>
                    {permsChanged && (
                      <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#e2e8f0', fontSize: 11 }} onClick={resetPendingPerms}>
                        <X size={11} /> 되돌리기
                      </button>
                    )}
                    <button
                      style={{ ...S.btn, background: permsChanged ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.03)', borderColor: permsChanged ? 'rgba(16,185,129,0.4)' : '#1e2d3d', color: permsChanged ? '#10b981' : '#e2e8f0', cursor: permsChanged ? 'pointer' : 'default' }}
                      onClick={applyPerms}
                      disabled={!permsChanged}
                    >
                      <Save size={12} /> 적용
                    </button>
                  </div>
                }
              >
                {permsChanged && (
                  <div style={{ fontSize: 11, color: '#f59e0b', padding: '6px 12px', background: 'rgba(245,158,11,0.08)', borderRadius: 7, border: '1px solid rgba(245,158,11,0.2)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <AlertTriangle size={12} color="#f59e0b" />
                    변경 사항이 있습니다. [적용] 버튼을 눌러야 DB에 반영됩니다.
                  </div>
                )}
                <div style={{ overflowX: 'auto' }}>
                  <table style={S.table}>
                    <thead>
                      <tr>
                        <Th>기능 / 역할</Th>
                        {/* DB(authority)에서 받아온 역할 행을 그대로 컬럼으로 사용 — au_role은 영어 저장이므로 한국어 라벨로 변환해 표시 */}
                        {pendingPerms.map(a => <Th key={a.au_role}><RoleBadge role={AU_ROLE_LABEL[(a.au_role || '').toUpperCase()] || a.au_role} /></Th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {PERM_ROWS.map((row, id) => (
                        <tr key={row}>
                          <Td style={{ color: '#e2e8f0', fontWeight: 500 }}>{row}</Td>
                          {pendingPerms.map(auvo => (
                            <Td key={auvo.au_role}>
                              <button style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }} onClick={() => togglePerm(auvo.au_role, id)} title="클릭하여 토글">
                                {auvo[PERM_KEYS[id]]
                                  ? <CheckCircle size={17} color="#10b981" />
                                  : <XCircle size={17} color="#cbd5e1" />
                                }
                              </button>
                            </Td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ fontSize: 11, color: '#e2e8f0', textAlign: 'right' }}>※ 클릭하여 토글 후 [적용] 버튼을 눌러야 DB에 반영됩니다.</div>
              </Card>
            </>
          )}

          {/* ════ 탭: 로그인 이력 ════ */}
          {tab === 'history' && (
            <Card title="전체 로그인 이력" icon={Clock}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 11, color: '#e2e8f0' }}>사용자:</span>
                  <select style={S.input} value={historyFilter} onChange={e => setHistoryFilter(e.target.value)}>
                    <option>전체</option>
                    {[...new Set(loginHistory.map(h => h.lh_attempt_email))].map(n => <option key={n}>{n}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={S.table}>
                  <thead>
                    <tr><Th>사용자</Th><Th>로그인 유형</Th><Th>상태</Th><Th>IP</Th><Th>일시</Th></tr>
                  </thead>
                  <tbody>
                    {filteredHistory.map(h => {
                      return (
                        <tr key={h.lh_id}>
                          <Td style={{ color: '#ffffff', fontWeight: 500 }}>{h.lh_attempt_email}</Td>
                          <Td style={{ fontSize: 11, color: '#ffffff' }}>{h.lh_login_type}</Td>
                          <Td style={{ fontSize: 11, color: '#ffffff' }}>{h.lh_status}</Td>
                          <Td style={{ fontFamily: 'Share Tech Mono', fontSize: 10, color: '#ffffff' }}>{h.lh_ip_address}</Td>
                          <Td style={{ fontSize: 10, color: '#ffffff', whiteSpace: 'nowrap' }}>{h.lh_created_at}</Td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ════ 탭: 감사 로그 ════ */}
          {tab === 'audit' && (() => {
            const auditDates = ['전체', ...new Set(auditLog.map(l => (l.al_reg || '').slice(0, 10)).filter(Boolean))].sort((a, b) => a === '전체' ? -1 : b === '전체' ? 1 : b.localeCompare(a))
            const auditTypes = ['전체', ...new Set(auditLog.map(l => l.al_type))]
            const filteredAudit = auditLog.filter(l =>
              (auditDateFilter === '전체' || (l.al_reg || '').slice(0, 10) === auditDateFilter) &&
              (auditTypeFilter === '전체' || l.al_type === auditTypeFilter)
            )
            return (
              <Card title="감사 로그 (Audit Log)" icon={Activity} iconColor="#f59e0b">
                {/* 날짜 필터 */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 11, color: '#e2e8f0', marginRight: 2 }}>날짜</span>
                  {auditDates.map(d => (
                    <button key={d}
                      style={{ fontSize: 11, padding: '4px 12px', borderRadius: 20, cursor: 'pointer', transition: 'all 0.12s',
                        background: auditDateFilter === d ? 'rgba(245,158,11,0.12)' : 'rgba(255,255,255,0.03)',
                        border: `1px solid ${auditDateFilter === d ? 'rgba(245,158,11,0.4)' : '#1e2d3d'}`,
                        color: auditDateFilter === d ? '#f59e0b' : '#ffffff',
                        fontWeight: auditDateFilter === d ? 600 : 400 }}
                      onClick={() => setAuditDateFilter(d)}>
                      {d}
                    </button>
                  ))}
                </div>
                {/* 타입 필터 */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 11, color: '#e2e8f0', marginRight: 2 }}>타입</span>
                  {auditTypes.map(t => (
                    <button key={t}
                      style={{ fontSize: 11, padding: '4px 12px', borderRadius: 20, cursor: 'pointer', transition: 'all 0.12s',
                        background: auditTypeFilter === t ? 'rgba(245,158,11,0.12)' : 'rgba(255,255,255,0.03)',
                        border: `1px solid ${auditTypeFilter === t ? 'rgba(245,158,11,0.4)' : '#1e2d3d'}`,
                        color: auditTypeFilter === t ? '#f59e0b' : '#ffffff',
                        fontWeight: auditTypeFilter === t ? 600 : 400 }}
                      onClick={() => setAuditTypeFilter(t)}>
                      {t}
                    </button>
                  ))}
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={S.table}>
                    <thead>
                      <tr><Th>시간</Th><Th>수행자</Th><Th>수행자 역할</Th><Th>수행자 이메일</Th><Th>타입</Th><Th>대상</Th><Th>대상 이메일</Th><Th>내용</Th></tr>
                    </thead>
                    <tbody>
                      {filteredAudit.map(log => {
                        const tc = AUDIT_TYPE_CFG[log.al_type] || AUDIT_TYPE_CFG.UPDATE
                        return (
                          <tr key={log.al_id}>
                            <Td style={{ fontSize: 10, color: '#ffffff', whiteSpace: 'nowrap' }}>{log.al_reg}</Td>
                            <Td style={{ color: '#ffffff', fontWeight: 500 }}>{log.al_source}</Td>
                            <Td style={{ color: '#e2e8f0', fontSize: 11 }}>{log.al_source_role || '—'}</Td>
                            <Td style={{ color: '#94a3b8', fontSize: 11 }}>{log.al_source_email || '—'}</Td>
                            <Td>
                              <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 4, background: tc.bg, color: tc.color, fontWeight: 700, letterSpacing: 0.5 }}>{log.al_type}</span>
                            </Td>
                            <Td style={{ color: '#ffffff', fontWeight: 500 }}>{log.al_target}</Td>
                            <Td style={{ color: '#e2e8f0', fontSize: 11 }}>{log.al_target_email || '—'}</Td>
                            <Td style={{ color: '#ffffff' }}>{log.al_context}</Td>
                          </tr>
                        )
                      })}
                      {filteredAudit.length === 0 && (
                        <tr><td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: '#e2e8f0', fontSize: 12 }}>조건에 맞는 감사 로그가 없습니다.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            )
          })()}

          {/* ════ 탭: 회사 관리 ════ */}
          {tab === 'companies' && companyDetailName && (() => {
            const companyUsers = users
              .filter(u => u.company === companyDetailName)
              .sort((a, b) => (parseInt(a.employeeNo, 10) || 0) - (parseInt(b.employeeNo, 10) || 0))
            const c = companies.find(x => x.cmp_name === companyDetailName)
            return (
              <Card title={`소속 사용자 — ${companyDetailName}`} icon={Building2} iconColor="#8b5cf6"
                action={
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {c?.cmp_status === 'PENDING' && (
                      confirmApproveCompany ? (
                        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                          <span style={{ fontSize: 11, color: '#f59e0b' }}>승인하시겠습니까?</span>
                          <button style={{ ...S.btn, padding: '3px 10px', fontSize: 11 }} onClick={() => approveCompany(c.cmp_id)}>확인</button>
                          <button style={S.iconBtn} onClick={() => setConfirmApproveCompany(false)}><X size={11} color="#cbd5e1" /></button>
                        </div>
                      ) : (
                        <button style={{ ...S.btn, background: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.3)', color: '#10b981' }} onClick={() => setConfirmApproveCompany(true)}>
                          <CheckCircle size={12} /> 승인
                        </button>
                      )
                    )}
                    {c?.cmp_status === 'WITHDRAWN' && (
                      <span style={{ fontSize: 11, padding: '5px 10px', borderRadius: 8, background: 'rgba(239,68,68,0.1)', color: '#ef4444' }}>탈퇴된 회사</span>
                    )}
                    <button style={{ ...S.btn, ...(c?.cmp_status === 'WITHDRAWN' ? { opacity: 0.4, cursor: 'not-allowed' } : {}) }}
                      disabled={c?.cmp_status === 'WITHDRAWN'}
                      onClick={() => {
                        const matched = companies.find(co => co.cmp_name === companyDetailName)
                        setNewUser({ name: '', email: '', password: '', role: '뷰어', tier: matched ? getCompanyPlan(matched.cmp_id) : 'Basic', max_security_level: 1, company: companyDetailName, companyId: matched ? String(matched.cmp_id) : '', isPersonal: false, companyLocked: true, emailChecked: false, employeeNo: '', employeeNoChecked: false })
                        setShowAddUser(true)
                        if (matched) suggestNextEmployeeNo(matched.cmp_id)
                      }}>
                      <UserPlus size={12} /> 사용자 추가
                    </button>
                    <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#ffffff' }} onClick={() => { setCompanyDetailName(null); setConfirmApproveCompany(false) }}>
                      <ArrowLeft size={12} /> 목록으로
                    </button>
                  </div>
                }
              >
                <div style={S.kpiGrid}>
                  {[
                    { label: '플랜',     value: c ? getCompanyPlan(c.cmp_id) : '—', color: '#8b5cf6' },
                    { label: '소속 인원', value: `${companyUsers.filter(u => u.status !== 'WITHDRAWN').length}명`,  color: '#00d4ff' }, // 탈퇴 제외(활성+잠금)
                    { label: '활성 계정', value: `${companyUsers.filter(u => u.status === 'ACTIVE').length}명`, color: '#10b981' },
                    { label: '잠금 계정', value: `${companyUsers.filter(u => u.locked).length}개`, color: '#ef4444' },
                  ].map(k => (
                    <div key={k.label} style={{ background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 10, padding: '12px 14px' }}>
                      <div style={{ fontSize: 18, fontWeight: 700, color: k.color, fontFamily: 'Rajdhani' }}>{k.value}</div>
                      <div style={{ fontSize: 10, color: '#e2e8f0', marginTop: 2 }}>{k.label}</div>
                    </div>
                  ))}
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={S.table}>
                    <thead>
                      <tr><Th>사원번호</Th><Th>이름</Th><Th>이메일</Th><Th>역할</Th><Th>플랜</Th><Th>상태</Th><Th>마지막 로그인</Th><Th>잠금</Th><Th>삭제</Th></tr>
                    </thead>
                    <tbody>
                      {companyUsers.length === 0 ? (
                        <tr><td colSpan={9} style={{ padding: '24px', textAlign: 'center', color: '#e2e8f0', fontSize: 12 }}>소속 사용자가 없습니다.</td></tr>
                      ) : companyUsers.map(u => (
                        <tr key={u.id} style={{ background: u.locked ? 'rgba(239,68,68,0.03)' : 'transparent' }}>
                          <Td style={{ color: '#e2e8f0', fontSize: 11 }}>{u.employeeNo || '—'}</Td>
                          <Td style={{ color: '#ffffff', fontWeight: 500 }}>{u.name}</Td>
                          <Td style={{ color: '#e2e8f0', fontSize: 11 }}>{u.email}</Td>
                          <Td>
                            {editingRole === u.id ? (
                              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                {['관리자', '운영자', '뷰어'].map(r => (
                                  <button key={r}
                                    style={{ fontSize: 10, padding: '3px 9px', borderRadius: 20, cursor: 'pointer', background: u.role === r ? ROLE_CFG[r].bg : 'transparent', border: `1px solid ${u.role === r ? ROLE_CFG[r].border : '#1e2d3d'}`, color: u.role === r ? ROLE_CFG[r].color : '#cbd5e1' }}
                                    onClick={() => changeRole(u.id, r)}>{r}</button>
                                ))}
                                <button style={S.iconBtn} onClick={() => setEditingRole(null)}><X size={11} color="#cbd5e1" /></button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }} onClick={() => setEditingRole(u.id)} title="클릭하여 역할 변경">
                                <RoleBadge role={u.role} />
                                <ChevronDown size={10} color="#cbd5e1" />
                              </div>
                            )}
                          </Td>
                          <Td><TierBadge tier={u.tier} /></Td>
                          <Td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: USER_STATUS_CFG[u.status]?.color || '#e2e8f0' }}>
                              <div style={{ width: 5, height: 5, borderRadius: '50%', background: USER_STATUS_CFG[u.status]?.color || '#e2e8f0' }} />
                              {USER_STATUS_CFG[u.status]?.label || u.status || '—'}
                            </div>
                          </Td>
                          <Td style={{ fontSize: 10, color: '#e2e8f0', whiteSpace: 'nowrap' }}>{u.lastLogin}</Td>
                          <Td>
                            {confirmLock === u.id ? (
                              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                <span style={{ fontSize: 10, color: u.locked ? '#10b981' : '#ef4444' }}>{u.locked ? '해제?' : '잠금?'}</span>
                                <button style={{ ...(u.locked ? S.btn : S.redBtn), padding: '3px 8px', fontSize: 10 }} onClick={() => { toggleLock(u.id); setConfirmLock(null) }}>확인</button>
                                <button style={S.iconBtn} onClick={() => setConfirmLock(null)}><X size={11} color="#cbd5e1" /></button>
                              </div>
                            ) : (
                              <button
                                style={{ ...S.iconBtn, borderColor: u.locked ? 'rgba(239,68,68,0.3)' : '#1e2d3d', opacity: u.status === 'WITHDRAWN' ? 0.4 : 1, cursor: u.status === 'WITHDRAWN' ? 'not-allowed' : 'pointer' }}
                                onClick={() => setConfirmLock(u.id)}
                                disabled={u.status === 'WITHDRAWN'}
                                title={u.status === 'WITHDRAWN' ? '탈퇴된 계정' : (u.locked ? '잠금 해제' : '계정 잠금')}
                              >
                                {u.locked ? <Lock size={11} color="#ef4444" /> : <Unlock size={11} color="#cbd5e1" />}
                              </button>
                            )}
                          </Td>
                          <Td>
                            {confirmDelete === u.id ? (
                              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                <span style={{ fontSize: 10, color: '#ef4444' }}>삭제?</span>
                                <button style={{ ...S.redBtn, padding: '3px 8px', fontSize: 10 }} onClick={() => deleteUser(u.id)}>확인</button>
                                <button style={S.iconBtn} onClick={() => setConfirmDelete(null)}><X size={11} color="#cbd5e1" /></button>
                              </div>
                            ) : (
                              <button
                                style={{ ...S.iconBtn, opacity: u.status === 'WITHDRAWN' ? 0.4 : 1, cursor: u.status === 'WITHDRAWN' ? 'not-allowed' : 'pointer' }}
                                onClick={() => setConfirmDelete(u.id)}
                                disabled={u.status === 'WITHDRAWN'}
                                title={u.status === 'WITHDRAWN' ? '탈퇴된 계정' : '삭제'}
                              >
                                <Trash2 size={11} color="#ef4444" />
                              </button>
                            )}
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )
          })()}

          {tab === 'companies' && !companyDetailName && (
            <Card title="회사 관리" icon={Building2} iconColor="#8b5cf6"
              action={
                <button style={S.btn} onClick={() => setShowAddCompany(true)}>
                  <Plus size={12} /> 회사 추가
                </button>
              }
            >
              {/* 회사명 검색 */}
              <div style={{ position: 'relative', maxWidth: 260 }}>
                <Search size={12} color="#cbd5e1" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                <input style={{ ...S.input, width: '100%', paddingLeft: 30, boxSizing: 'border-box' }}
                  placeholder="회사명 검색…"
                  value={companySearch} onChange={e => setCompanySearch(e.target.value)} />
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={S.table}>
                  <thead>
                    <tr><Th>회사명(클릭시 상세보기/카메라 보기)</Th><Th>사업자번호</Th><Th>이메일</Th><Th>상태</Th><Th>플랜</Th><Th>소속 인원</Th><Th>잠금</Th><Th>삭제</Th></tr>
                  </thead>
                  <tbody>
                    {filteredCompanies.map(c => {
                      const memberCount = users.filter(u => u.company === c.cmp_name).length
                      const locked = c.cmp_status === 'SUSPENDED'
                      const pending = c.cmp_status === 'PENDING'
                      const withdrawn = c.cmp_status === 'WITHDRAWN'
                      const rowBg = locked ? 'rgba(212,175,55,0.06)' : pending ? 'rgba(245,158,11,0.05)' : 'transparent'
                      return (
                        <tr key={c.cmp_id} style={{ background: rowBg, opacity: withdrawn ? 0.5 : 1 }}>
                          <Td>
                            <span
                              style={{ color: '#8b5cf6', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'rgba(139,92,246,0.4)' }}
                              onClick={() => setCompanyPopup({ companyName: c.cmp_name, userName: c.cmp_name, isPersonal: false })}
                              title="클릭하여 상세 보기"
                            >
                              {c.cmp_name}
                            </span>
                          </Td>
                          <Td style={{ fontFamily: 'Share Tech Mono', fontSize: 10, color: '#ffffff' }}>{c.cmp_business_number}</Td>
                          <Td style={{ fontSize: 11, color: '#ffffff' }}>{c.cmp_email}</Td>
                          <Td>
                            {pending ? (
                              confirmApproveCompanyId === c.cmp_id ? (
                                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                  <button style={{ ...S.btn, background: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.3)', color: '#10b981', padding: '3px 8px', fontSize: 10 }}
                                    onClick={() => approveCompany(c.cmp_id)}>승인</button>
                                  <button style={{ ...S.btn, padding: '3px 8px', fontSize: 10 }}
                                    onClick={() => setConfirmApproveCompanyId(null)}>취소</button>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}
                                  onClick={() => setConfirmApproveCompanyId(c.cmp_id)}
                                  title="클릭하여 승인"
                                >
                                  <span style={{ fontSize: 10, padding: '2px 9px', borderRadius: 20, background: `${COMPANY_STATUS_CFG[c.cmp_status]?.color || '#94a3b8'}15`, color: COMPANY_STATUS_CFG[c.cmp_status]?.color || '#94a3b8' }}>
                                    {COMPANY_STATUS_CFG[c.cmp_status]?.label || c.cmp_status}
                                  </span>
                                  <ChevronDown size={10} color="#cbd5e1" />
                                </div>
                              )
                            ) : (
                              <span style={{ fontSize: 10, padding: '2px 9px', borderRadius: 20, background: `${COMPANY_STATUS_CFG[c.cmp_status]?.color || '#94a3b8'}15`, color: COMPANY_STATUS_CFG[c.cmp_status]?.color || '#94a3b8' }}>
                                {COMPANY_STATUS_CFG[c.cmp_status]?.label || c.cmp_status || '—'}
                              </span>
                            )}
                          </Td>
                          <Td>
                            {editingCompanyPlan === c.cmp_id ? (
                              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                {['Enterprise', 'Pro', 'Basic'].map(t => (
                                  <button key={t}
                                    style={{ fontSize: 10, padding: '3px 9px', borderRadius: 20, cursor: 'pointer', background: getCompanyPlan(c.cmp_id) === t ? TIER_CFG[t].bg : 'transparent', border: `1px solid ${getCompanyPlan(c.cmp_id) === t ? TIER_CFG[t].color : '#1e2d3d'}`, color: getCompanyPlan(c.cmp_id) === t ? TIER_CFG[t].color : '#cbd5e1' }}
                                    onClick={() => changeCompanyPlan(c.cmp_id, t)}>{t}</button>
                                ))}
                                <button style={S.iconBtn} onClick={() => setEditingCompanyPlan(null)}><X size={11} color="#cbd5e1" /></button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: withdrawn ? 'not-allowed' : 'pointer' }} onClick={() => !withdrawn && setEditingCompanyPlan(c.cmp_id)} title={withdrawn ? '탈퇴된 회사' : '클릭하여 플랜 변경'}>
                                <TierBadge tier={getCompanyPlan(c.cmp_id)} />
                                {!withdrawn && <ChevronDown size={10} color="#cbd5e1" />}
                              </div>
                            )}
                          </Td>
                          <Td style={{ color: '#e2e8f0', fontSize: 12 }}>{memberCount}명</Td>
                          <Td>
                            <button
                              style={{ ...S.iconBtn, borderColor: locked ? 'rgba(212,175,55,0.4)' : '#1e2d3d', opacity: (withdrawn || pending) ? 0.4 : 1, cursor: (withdrawn || pending) ? 'not-allowed' : 'pointer' }}
                              onClick={() => !withdrawn && !pending && toggleLockCompany(c.cmp_id)}
                              disabled={withdrawn || pending}
                              title={withdrawn ? '탈퇴된 회사' : pending ? '승인 대기 중인 회사' : (locked ? '잠금 해제' : '계정 잠금')}
                            >
                              {locked ? <Lock size={11} color="#D4AF37" /> : <Unlock size={11} color="#cbd5e1" />}
                            </button>
                          </Td>
                          <Td>
                            {withdrawn ? (
                              <span style={{ fontSize: 10, color: '#94a3b8' }}>삭제됨</span>
                            ) : confirmDeleteCompany === c.cmp_id ? (
                              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                <span style={{ fontSize: 10, color: '#ef4444' }}>삭제?</span>
                                <button style={{ ...S.redBtn, padding: '3px 8px', fontSize: 10 }} onClick={() => deleteCompany(c.cmp_id)}>확인</button>
                                <button style={S.iconBtn} onClick={() => setConfirmDeleteCompany(null)}><X size={11} color="#cbd5e1" /></button>
                              </div>
                            ) : (
                              <button style={S.iconBtn} title="삭제" onClick={() => setConfirmDeleteCompany(c.cmp_id)}>
                                <Trash2 size={11} color="#ef4444" />
                              </button>
                            )}
                          </Td>
                        </tr>
                      )
                    })}
                    {filteredCompanies.length === 0 && (
                      <tr><td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: '#e2e8f0', fontSize: 12 }}>
                        {companies.length === 0 ? '등록된 회사가 없습니다.' : '검색 결과가 없습니다.'}
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── 회사 추가 모달 ── */}
          {showAddCompany && (
            <div style={S.overlay}>
              <div style={S.modal}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Building2 size={14} color="#8b5cf6" />
                    <span style={{ fontSize: 14, fontWeight: 600, color: '#ffffff' }}>회사 추가</span>
                  </div>
                  <button style={S.iconBtn}
                    onClick={() => { setNewCompany({ cmp_name: '', cmp_business_number: '', cmp_email: '', cmp_password: '', plan: 'Basic', emailChecked: false, businessNumberChecked: false }); setShowAddCompany(false) }}>
                    <X size={13} color="#cbd5e1" />
                  </button>
                </div>
                {/* 이메일(cmp_email) + 중복 확인 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>이메일</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input style={{ ...S.input, flex: 1, opacity: newCompany.emailChecked ? 0.6 : 1 }}
                      placeholder="company@example.com" value={newCompany.cmp_email} disabled={newCompany.emailChecked}
                      onChange={e => setNewCompany(p => ({ ...p, cmp_email: e.target.value, emailChecked: false }))} />
                    <button
                      style={{ ...S.btn, whiteSpace: 'nowrap', background: newCompany.emailChecked ? 'rgba(16,185,129,0.1)' : 'rgba(0,212,255,0.07)', borderColor: newCompany.emailChecked ? 'rgba(16,185,129,0.4)' : 'rgba(0,212,255,0.2)', color: newCompany.emailChecked ? '#10b981' : '#00d4ff' }}
                      onClick={checkCompanyEmailDup} disabled={!newCompany.cmp_email.trim() || newCompany.emailChecked}>
                      {newCompany.emailChecked ? <CheckCircle size={12} /> : <Mail size={12} />}
                      {newCompany.emailChecked ? '사용 가능' : '중복 확인'}
                    </button>
                  </div>
                </div>
                {/* 사업자등록번호 + 중복 확인 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>사업자등록번호</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input style={{ ...S.input, flex: 1, opacity: newCompany.businessNumberChecked ? 0.6 : 1 }}
                      placeholder="사업자등록번호 입력" value={newCompany.cmp_business_number} disabled={newCompany.businessNumberChecked}
                      onChange={e => setNewCompany(p => ({ ...p, cmp_business_number: e.target.value, businessNumberChecked: false }))} />
                    <button
                      style={{ ...S.btn, whiteSpace: 'nowrap', background: newCompany.businessNumberChecked ? 'rgba(16,185,129,0.1)' : 'rgba(0,212,255,0.07)', borderColor: newCompany.businessNumberChecked ? 'rgba(16,185,129,0.4)' : 'rgba(0,212,255,0.2)', color: newCompany.businessNumberChecked ? '#10b981' : '#00d4ff' }}
                      onClick={checkCompanyBusinessNumberDup} disabled={!newCompany.cmp_business_number.trim() || newCompany.businessNumberChecked}>
                      {newCompany.businessNumberChecked ? <CheckCircle size={12} /> : <Mail size={12} />}
                      {newCompany.businessNumberChecked ? '사용 가능' : '중복 확인'}
                    </button>
                  </div>
                </div>
                {/* 비밀번호 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>비밀번호</div>
                  <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }}
                    type="password" placeholder="초기 비밀번호 입력" value={newCompany.cmp_password}
                    onChange={e => setNewCompany(p => ({ ...p, cmp_password: e.target.value }))} />
                </div>
                {/* 회사명 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>회사명</div>
                  <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }}
                    placeholder="회사명 입력" value={newCompany.cmp_name}
                    onChange={e => setNewCompany(p => ({ ...p, cmp_name: e.target.value }))} />
                </div>
                {/* 플랜 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>플랜</div>
                  <select style={{ ...S.input, width: '100%' }} value={newCompany.plan}
                    onChange={e => setNewCompany(p => ({ ...p, plan: e.target.value }))}>
                    {['Basic', 'Pro', 'Enterprise'].map(o => <option key={o}>{o}</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
                  <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#ffffff' }}
                    onClick={() => { setNewCompany({ cmp_name: '', cmp_business_number: '', cmp_email: '', cmp_password: '', plan: 'Basic', emailChecked: false, businessNumberChecked: false }); setShowAddCompany(false) }}>
                    취소
                  </button>
                  <button style={{ ...S.btn, background: 'rgba(139,92,246,0.1)', borderColor: 'rgba(139,92,246,0.3)', color: '#8b5cf6' }} onClick={addCompany}
                    disabled={!newCompany.emailChecked || !newCompany.businessNumberChecked}>
                    <Save size={12} /> 확인
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ════ 탭: 보안 설정 ════ */}
          {tab === 'security' && (
            <>
              {securityChanged && (
                <div style={{ fontSize: 11, color: '#f59e0b', padding: '6px 12px', background: 'rgba(245,158,11,0.08)', borderRadius: 7, border: '1px solid rgba(245,158,11,0.2)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={12} color="#f59e0b" />
                  변경 사항이 있습니다. [적용] 버튼을 눌러야 DB에 반영됩니다.
                </div>
              )}

              <Card title="비밀번호 정책" icon={Key} iconColor="#8b5cf6">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #1e2d3d' }}>
                    <div>
                      <div style={{ fontSize: 12, color: '#ffffff', fontWeight: 500 }}>최소 비밀번호 길이</div>
                      <div style={{ fontSize: 11, color: '#e2e8f0', marginTop: 2 }}>현재: {pendingSecurity.minPasswordLength}자</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <input type="range" min={6} max={20} value={pendingSecurity.minPasswordLength}
                        onChange={e => setPendingSecurity(p => ({ ...p, minPasswordLength: +e.target.value }))}
                        style={{ width: 120, accentColor: '#8b5cf6' }} />
                      <span style={{ fontFamily: 'Share Tech Mono', color: '#8b5cf6', fontSize: 15, minWidth: 26 }}>{pendingSecurity.minPasswordLength}</span>
                    </div>
                  </div>
                  {[
                    { key: 'requireUppercase', label: '대문자 포함 필수',   desc: '최소 1개 대문자 필요' },
                    { key: 'requireNumber',    label: '숫자 포함 필수',     desc: '최소 1개 숫자 필요' },
                    { key: 'requireSpecial',   label: '특수문자 포함 필수', desc: '!, @, # 등 특수문자 필요' },
                  ].map(({ key, label, desc }) => (
                    <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #1e2d3d' }}>
                      <div>
                        <div style={{ fontSize: 12, color: '#ffffff', fontWeight: 500 }}>{label}</div>
                        <div style={{ fontSize: 11, color: '#e2e8f0', marginTop: 2 }}>{desc}</div>
                      </div>
                      <button onClick={() => setPendingSecurity(p => ({ ...p, [key]: !p[key] }))} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                        {pendingSecurity[key] ? <CheckCircle size={23} color="#10b981" /> : <XCircle size={23} color="#cbd5e1" />}
                      </button>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12 }}>
                    <div>
                      <div style={{ fontSize: 12, color: '#ffffff', fontWeight: 500 }}>비밀번호 만료 주기</div>
                      <div style={{ fontSize: 11, color: '#e2e8f0', marginTop: 2 }}>현재: {pendingSecurity.passwordExpireDays}일마다 변경</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <input type="range" min={30} max={365} step={30} value={pendingSecurity.passwordExpireDays}
                        onChange={e => setPendingSecurity(p => ({ ...p, passwordExpireDays: +e.target.value }))}
                        style={{ width: 120, accentColor: '#8b5cf6' }} />
                      <span style={{ fontFamily: 'Share Tech Mono', color: '#8b5cf6', fontSize: 13, minWidth: 40 }}>{pendingSecurity.passwordExpireDays}일</span>
                    </div>
                  </div>
                </div>
              </Card>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                <Card title="세션 & 로그인 설정" icon={Clock}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 8 }}>
                        <span style={{ color: '#ffffff', fontWeight: 500 }}>세션 타임아웃</span>
                        <span style={{ fontFamily: 'Share Tech Mono', color: '#00d4ff' }}>{pendingSecurity.sessionTimeoutMinutes}분</span>
                      </div>
                      <input type="range" min={10} max={120} step={10} value={pendingSecurity.sessionTimeoutMinutes}
                        onChange={e => setPendingSecurity(p => ({ ...p, sessionTimeoutMinutes: +e.target.value }))}
                        style={{ width: '100%', accentColor: '#00d4ff' }} />
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 8 }}>
                        <span style={{ color: '#ffffff', fontWeight: 500 }}>로그인 실패 잠금 횟수</span>
                        <span style={{ fontFamily: 'Share Tech Mono', color: '#ef4444' }}>{pendingSecurity.maxFailedLogins}회</span>
                      </div>
                      <input type="range" min={3} max={10} value={pendingSecurity.maxFailedLogins}
                        onChange={e => setPendingSecurity(p => ({ ...p, maxFailedLogins: +e.target.value }))}
                        style={{ width: '100%', accentColor: '#ef4444' }} />
                    </div>
                  </div>
                </Card>

                <Card title="IP 화이트리스트" icon={Shield} iconColor="#f59e0b">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {pendingSecurity.ipWhitelist.map((ip, i) => (
                      <div key={ip.ss_id ?? `new-${i}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 12px', background: 'rgba(0,0,0,0.2)', borderRadius: 6, border: '1px solid #1e2d3d' }}>
                        <span style={{ fontFamily: 'Share Tech Mono', fontSize: 11, color: '#e2e8f0' }}>{ip.value}</span>
                        <button style={S.iconBtn} onClick={() => setPendingSecurity(p => ({ ...p, ipWhitelist: p.ipWhitelist.filter((_, j) => j !== i) }))}>
                          <X size={11} color="#ef4444" />
                        </button>
                      </div>
                    ))}
                    <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                      <input style={{ ...S.input, flex: 1 }} placeholder="192.168.1.0/24" value={newIp}
                        onChange={e => setNewIp(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter' && newIp.trim()) { setPendingSecurity(p => ({ ...p, ipWhitelist: [...p.ipWhitelist, { ss_id: null, value: newIp.trim() }] })); setNewIp('') } }} />
                      <button style={S.btn}
                        onClick={() => { if (newIp.trim()) { setPendingSecurity(p => ({ ...p, ipWhitelist: [...p.ipWhitelist, { ss_id: null, value: newIp.trim() }] })); setNewIp('') } }}>
                        <Plus size={12} /> 추가
                      </button>
                    </div>
                  </div>
                </Card>
              </div>

              {/* 보안 설정 적용 버튼 */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '4px 0' }}>
                {securityChanged && (
                  <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#e2e8f0', fontSize: 11 }} onClick={resetPendingSecurity}>
                    <X size={11} /> 되돌리기
                  </button>
                )}
                <button
                  style={{ ...S.btn, background: securityChanged ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.03)', borderColor: securityChanged ? 'rgba(16,185,129,0.4)' : '#1e2d3d', color: securityChanged ? '#10b981' : '#e2e8f0', cursor: securityChanged ? 'pointer' : 'default' }}
                  onClick={applySecurity}
                  disabled={!securityChanged}
                >
                  <Save size={12} /> 적용
                </button>
              </div>
            </>
          )}

          {/* ════ 탭: 이용 약관 관리 — 목록 ════ */}
          {tab === 'terms' && selectedTermId == null && !addingTerm && (
            <Card title="이용 약관 관리" icon={FileText} iconColor="#00d4ff"
              action={
                <button style={S.btn} onClick={openAddTerm}><Plus size={12} /> 약관 추가</button>
              }
            >
              {/* 필수 약관 필터 */}
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  style={{ ...S.btn, padding: '5px 14px', fontSize: 11, background: !termReqOnly ? 'rgba(0,212,255,0.1)' : 'transparent', borderColor: !termReqOnly ? 'rgba(0,212,255,0.4)' : '#1e2d3d', color: !termReqOnly ? '#00d4ff' : '#e2e8f0' }}
                  onClick={() => setTermReqOnly(false)}
                >
                  전체
                </button>
                <button
                  style={{ ...S.btn, padding: '5px 14px', fontSize: 11, background: termReqOnly ? 'rgba(239,68,68,0.1)' : 'transparent', borderColor: termReqOnly ? 'rgba(239,68,68,0.4)' : '#1e2d3d', color: termReqOnly ? '#ef4444' : '#e2e8f0' }}
                  onClick={() => setTermReqOnly(true)}
                >
                  필수만
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {terms.filter(t => !termReqOnly || !!t.t_req).map(t => (
                  <div key={t.t_id}
                    onClick={() => openTerm(t.t_id)}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', borderRadius: 8, border: '1px solid #1e2d3d', cursor: 'pointer', background: 'rgba(255,255,255,0.02)' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <FileText size={13} color="#00d4ff" />
                      <span style={{ fontSize: 13, color: '#ffffff', fontWeight: 500 }}>{t.t_title}</span>
                      <span style={{ fontSize: 10, color: '#e2e8f0' }}>v{t.t_version} · {t.t_upreg || t.t_reg}</span>
                      {!!t.t_req && (
                        <span style={{ fontSize: 10, padding: '2px 9px', borderRadius: 20, background: 'rgba(239,68,68,0.1)', color: '#ef4444' }}>필수</span>
                      )}
                    </div>
                    <span style={{ fontSize: 10, padding: '2px 9px', borderRadius: 20, background: t.t_upload ? 'rgba(16,185,129,0.1)' : 'rgba(100,116,139,0.1)', color: t.t_upload ? '#10b981' : '#cbd5e1' }}>
                      {t.t_upload ? '게시됨' : '미게시'}
                    </span>
                  </div>
                ))}
                {terms.filter(t => !termReqOnly || !!t.t_req).length === 0 && (
                  <div style={{ textAlign: 'center', padding: '24px', color: '#e2e8f0', fontSize: 12 }}>
                    {termReqOnly ? '필수 약관이 없습니다.' : '등록된 약관이 없습니다.'}
                  </div>
                )}
              </div>
            </Card>
          )}

          {/* ════ 탭: 이용 약관 관리 — 약관 추가 폼 ════ */}
          {tab === 'terms' && selectedTermId == null && addingTerm && (
            <Card title="약관 추가" icon={FileText} iconColor="#00d4ff"
              action={
                <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#ffffff' }} onClick={cancelAddTerm}>
                  <ArrowLeft size={12} /> 목록으로
                </button>
              }
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 8 }}>
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>약관 제목</div>
                  <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }} placeholder="예: 마케팅 정보 수신 동의"
                    value={newTermDraft.t_title} onChange={e => setNewTermDraft(p => ({ ...p, t_title: e.target.value }))} />
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>약관 타입</div>
                  <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }} placeholder="예: MARKETING"
                    value={newTermDraft.t_type} onChange={e => setNewTermDraft(p => ({ ...p, t_type: e.target.value }))} />
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>버전 (기본 1.0.0)</div>
                  <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }} placeholder="1.0.0"
                    value={newTermDraft.t_version} onChange={e => setNewTermDraft(p => ({ ...p, t_version: e.target.value }))} />
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>약관 내용</div>
                <textarea
                  value={newTermDraft.t_context}
                  onChange={e => setNewTermDraft(p => ({ ...p, t_context: e.target.value }))}
                  placeholder="약관 내용을 입력하세요"
                  style={{ ...S.input, width: '100%', boxSizing: 'border-box', minHeight: 280, resize: 'vertical', lineHeight: 1.6, fontFamily: 'inherit' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#94a3b8', cursor: 'pointer' }}>
                  <input type="checkbox" checked={!!newTermDraft.t_req}
                    onChange={e => setNewTermDraft(p => ({ ...p, t_req: e.target.checked ? 1 : 0 }))} />
                  필수 동의
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {/* 임시저장: 미게시(t_upload=false) 상태로 저장 */}
                  <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#e2e8f0' }} onClick={() => saveNewTerm(false)}>
                    <Save size={12} /> 임시저장
                  </button>
                  {/* 저장: 게시(t_upload=true) 상태로 저장 */}
                  <button style={{ ...S.btn, background: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.4)', color: '#10b981' }} onClick={() => saveNewTerm(true)}>
                    <CheckCircle size={12} /> 저장
                  </button>
                </div>
              </div>
            </Card>
          )}

          {tab === 'terms' && selectedTermId != null && (() => {
            const term = terms.find(t => t.t_id === selectedTermId)
            if (!term) return null
            const view = editingTerm ? termDraft : term
            return (
              <>
                {termsChanged && (
                  <div style={{ fontSize: 11, color: '#f59e0b', padding: '6px 12px', background: 'rgba(245,158,11,0.08)', borderRadius: 7, border: '1px solid rgba(245,158,11,0.2)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <AlertTriangle size={12} color="#f59e0b" />
                    변경 사항이 있습니다. [적용] 버튼을 눌러야 DB에 반영됩니다.
                  </div>
                )}
                <Card title={term.t_title} icon={FileText} iconColor="#00d4ff"
                  action={
                    <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#ffffff' }} onClick={backToTermList}>
                      <ArrowLeft size={12} /> 목록으로
                    </button>
                  }
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 8 }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>약관명</div>
                      <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }} disabled={!editingTerm}
                        value={view.t_title} onChange={e => setTermDraft(p => ({ ...p, t_title: e.target.value }))} />
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>버전</div>
                      <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }} disabled={!editingTerm}
                        value={view.t_version} onChange={e => setTermDraft(p => ({ ...p, t_version: e.target.value }))} />
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>등록일 / 게시일</div>
                      <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }} disabled
                        value={`${term.t_reg || '—'} / ${term.t_upreg || '—'}`} readOnly />
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>약관 내용</div>
                    <textarea disabled={!editingTerm}
                      value={view.t_context}
                      onChange={e => setTermDraft(p => ({ ...p, t_context: e.target.value }))}
                      style={{ ...S.input, width: '100%', boxSizing: 'border-box', minHeight: 280, resize: 'vertical', lineHeight: 1.6, fontFamily: 'inherit' }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, fontSize: 11, fontWeight: 600, background: term.t_upload ? 'rgba(16,185,129,0.1)' : 'rgba(100,116,139,0.1)', border: `1px solid ${term.t_upload ? 'rgba(16,185,129,0.3)' : '#1e2d3d'}`, color: term.t_upload ? '#10b981' : '#cbd5e1' }}>
                        {term.t_upload ? <CheckCircle size={13} color="#10b981" /> : <XCircle size={13} color="#cbd5e1" />}
                        {term.t_upload ? '게시됨' : '미게시'}
                      </span>
                      {!term.t_upload && !editingTerm && (
                        <button style={S.btn} onClick={() => publishTerm(term.t_id)}>
                          <CheckCircle size={12} /> 게시
                        </button>
                      )}
                      {editingTerm ? (
                        <>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#94a3b8', cursor: 'pointer' }}>
                            <input type="checkbox" checked={!!view.t_req}
                              onChange={e => setTermDraft(p => ({ ...p, t_req: e.target.checked ? 1 : 0 }))} />
                            필수 동의
                          </label>
                          {/* 게시 여부도 수정 폼에서 함께 변경 — [적용] 시 updateTerm으로 저장됨 */}
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#94a3b8', cursor: 'pointer' }}>
                            <input type="checkbox" checked={!!view.t_upload}
                              onChange={e => setTermDraft(p => ({ ...p, t_upload: e.target.checked }))} />
                            게시
                          </label>
                        </>
                      ) : (
                        !!term.t_req && (
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, fontSize: 11, fontWeight: 600, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444' }}>
                            필수 동의
                          </span>
                        )
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {!editingTerm ? (
                        <button style={S.btn} onClick={startEditTerm}><Save size={12} /> 수정</button>
                      ) : (
                        <>
                          <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#e2e8f0', fontSize: 11 }} onClick={cancelEditTerm}>
                            <X size={11} /> 취소
                          </button>
                          <button
                            style={{ ...S.btn, background: termsChanged ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.03)', borderColor: termsChanged ? 'rgba(16,185,129,0.4)' : '#1e2d3d', color: termsChanged ? '#10b981' : '#e2e8f0', cursor: termsChanged ? 'pointer' : 'default' }}
                            onClick={applyTerm}
                            disabled={!termsChanged}
                          >
                            <Save size={12} /> 적용
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </Card>
              </>
            )
          })()}

          {/* ════ 탭: 관리자 계정 관리 (총관리자 전용) ════ */}
          {tab === 'admins' && (
            <Card title="관리자 계정 관리" icon={ShieldAlert} iconColor="#ef4444"
              action={
                <button style={S.btn} onClick={() => setShowAddAdmin(true)}>
                  <UserPlus size={12} /> 관리자 추가
                </button>
              }
            >
              <div style={{ fontSize: 11, color: '#e2e8f0', padding: '6px 12px', background: 'rgba(239,68,68,0.06)', borderRadius: 8, border: '1px solid rgba(239,68,68,0.15)', marginBottom: 4 }}>
                총관리자 전용 메뉴입니다.
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={S.table}>
                  <thead>
                    <tr><Th>이름</Th><Th>이메일</Th><Th>마지막 로그인</Th><Th>상태</Th><Th>삭제</Th></tr>
                  </thead>
                  <tbody>
                    {admins
                      .slice()
                      .sort((a, b) => (a.status === 'WITHDRAWN' ? 1 : 0) - (b.status === 'WITHDRAWN' ? 1 : 0))
                      .map(a => (
                      <tr key={a.id}>
                        <Td style={{ color: '#ffffff', fontWeight: 600 }}>{a.name}</Td>
                        <Td style={{ color: '#e2e8f0', fontSize: 11 }}>{a.email}</Td>
                        <Td style={{ fontSize: 10, color: '#e2e8f0', whiteSpace: 'nowrap' }}>{a.lastLogin}</Td>
                        <Td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: USER_STATUS_CFG[a.status]?.color || '#e2e8f0' }}>
                            <div style={{ width: 5, height: 5, borderRadius: '50%', background: USER_STATUS_CFG[a.status]?.color || '#e2e8f0' }} />
                            {USER_STATUS_CFG[a.status]?.label || a.status || '—'}
                          </div>
                        </Td>
                        <Td>
                          {user?.name === a.name ? (
                            <span style={{ fontSize: 10, color: '#e2e8f0' }}>본인</span>
                          ) : confirmDeleteAdmin === a.id ? (
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              <span style={{ fontSize: 10, color: '#ef4444' }}>삭제?</span>
                              <button style={{ ...S.redBtn, padding: '3px 8px', fontSize: 10 }} onClick={() => deleteAdmin(a.id)}>확인</button>
                              <button style={S.iconBtn} onClick={() => setConfirmDeleteAdmin(null)}><X size={11} color="#cbd5e1" /></button>
                            </div>
                          ) : (
                            <button style={S.iconBtn} title="삭제" onClick={() => setConfirmDeleteAdmin(a.id)}>
                              <Trash2 size={11} color="#ef4444" />
                            </button>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── 관리자 추가 모달 ── */}
          {showAddAdmin && (
            <div style={S.overlay}>
              <div style={S.modal}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ShieldAlert size={14} color="#ef4444" />
                    <span style={{ fontSize: 14, fontWeight: 600, color: '#ffffff' }}>관리자 추가</span>
                  </div>
                  <button style={S.iconBtn} onClick={() => setShowAddAdmin(false)}><X size={13} color="#ffffff" /></button>
                </div>
                {/* 이름 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>이름</div>
                  <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }}
                    placeholder="관리자 이름" value={newAdmin.name}
                    onChange={e => setNewAdmin(p => ({ ...p, name: e.target.value }))} />
                </div>
                {/* 이메일 + 중복 확인 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>이메일</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input style={{ ...S.input, flex: 1, opacity: newAdmin.emailChecked ? 0.6 : 1 }}
                      placeholder="admin@example.com" value={newAdmin.email} disabled={newAdmin.emailChecked}
                      onChange={e => setNewAdmin(p => ({ ...p, email: e.target.value, emailChecked: false }))} />
                    <button
                      style={{ ...S.btn, whiteSpace: 'nowrap', background: newAdmin.emailChecked ? 'rgba(16,185,129,0.1)' : 'rgba(0,212,255,0.07)', borderColor: newAdmin.emailChecked ? 'rgba(16,185,129,0.4)' : 'rgba(0,212,255,0.2)', color: newAdmin.emailChecked ? '#10b981' : '#00d4ff' }}
                      onClick={checkAdminEmailDup} disabled={!newAdmin.email.trim() || newAdmin.emailChecked}>
                      {newAdmin.emailChecked ? <CheckCircle size={12} /> : <Mail size={12} />}
                      {newAdmin.emailChecked ? '사용 가능' : '중복 확인'}
                    </button>
                  </div>
                </div>
                {/* 비밀번호 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>비밀번호</div>
                  <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' }}
                    type="password" placeholder="초기 비밀번호 입력" value={newAdmin.password}
                    onChange={e => setNewAdmin(p => ({ ...p, password: e.target.value }))} />
                </div>
                {/* 버튼 */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
                  <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#ffffff' }}
                    onClick={() => { setNewAdmin({ name: '', email: '', password: '', emailChecked: false }); setShowAddAdmin(false) }}>
                    취소
                  </button>
                  <button style={{ ...S.btn, background: 'rgba(239,68,68,0.1)', borderColor: 'rgba(239,68,68,0.4)', color: '#ef4444' }}
                    onClick={addAdmin}
                    disabled={!newAdmin.name.trim() || !newAdmin.email.trim() || !newAdmin.emailChecked}>
                    <UserPlus size={12} /> 추가
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ════ 탭: Q&A 관리 ════ */}
          {tab === 'qna' && selectedQna == null && (
            <Card title="Q&A 관리" icon={MessageCircle} iconColor="#00d4ff">
              <div style={{ overflowX: 'auto' }}>
                <table style={S.table}>
                  <thead>
                    <tr><Th>제목</Th><Th>작성자</Th><Th>작성일</Th><Th>상태</Th></tr>
                  </thead>
                  <tbody>
                    {qnaList
                      .slice()
                      .sort((a, b) => {
                        // 답변대기가 항상 위, 그 다음 답변완료/반려 — 각 그룹 내에서는 qa_id 내림차순(최신순)
                        const tier = q => (q.qa_result === 'answered' || q.qa_result === 'rejected') ? 1 : 0
                        const diff = tier(a) - tier(b)
                        return diff !== 0 ? diff : b.qa_id - a.qa_id
                      })
                      .map(q => (
                      <tr key={q.qa_id} style={{ cursor: 'pointer' }} onClick={() => openQna(q.qa_id)}>
                        <Td style={{ color: '#ffffff', fontWeight: 500 }}>{q.qa_title}</Td>
                        <Td style={{ color: '#e2e8f0', fontSize: 11 }}>{q.u_email}</Td>
                        <Td style={{ fontSize: 10, color: '#e2e8f0', whiteSpace: 'nowrap' }}>{q.qa_qreg}</Td>
                        <Td>
                          <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, fontWeight: 600,
                            background: q.qa_result === 'answered' ? 'rgba(16,185,129,0.1)' : q.qa_result === 'rejected' ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)',
                            color:      q.qa_result === 'answered' ? '#10b981'              : q.qa_result === 'rejected' ? '#ef4444'              : '#f59e0b' }}>
                            {q.qa_result === 'answered' ? '답변완료' : q.qa_result === 'rejected' ? '반려' : '답변대기'}
                          </span>
                        </Td>
                      </tr>
                    ))}
                    {qnaList.length === 0 && (
                      <tr><td colSpan={4} style={{ padding: '24px', textAlign: 'center', color: '#e2e8f0', fontSize: 12 }}>등록된 문의가 없습니다.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'qna' && selectedQna != null && (() => {
            const q = qnaList.find(x => x.qa_id === selectedQna)
            if (!q) return null
            // 답변 완료/반려된 문의는 수정 불가 (백엔드에서도 동일하게 차단)
            const qnaLocked = q.qa_result === 'answered' || q.qa_result === 'rejected'
            return (
              <Card title={q.qa_title} icon={MessageCircle} iconColor="#00d4ff"
                action={
                  <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#ffffff' }} onClick={backToQnaList}>
                    <ArrowLeft size={12} /> 목록으로
                  </button>
                }
              >
                <div style={{ fontSize: 11, color: '#e2e8f0' }}>{q.u_email} · {q.qa_qreg}</div>
                <div style={{ background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 8, padding: 14, fontSize: 12, color: '#ffffff', lineHeight: 1.6 }}>
                  {q.qa_inquiry}
                </div>
                {!qnaLocked && (
                  <div style={{ background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 8, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 600 }}>AI 모델</span>
                      <select
                        value={aiDraftSource}
                        onChange={e => setAiDraftSource(e.target.value)}
                        style={{ ...S.input, padding: '6px 10px', fontSize: 12 }}>
                        <option value="local">로컬 모델</option>
                        <option value="gemini">gemini-2.5</option>
                      </select>
                      <button style={{ ...S.btn, padding: '5px 14px', fontSize: 12 }} onClick={requestAiDraft} disabled={aiDraftLoading}>
                        확인
                      </button>
                      {aiDraftLoading && <span style={{ fontSize: 11, color: '#475569' }}>생성 중...</span>}
                    </div>
                    {aiDraftSource === 'local' && (
                      <div style={{ fontSize: 11, color: '#ef4444' }}>
                        서버 환경에 의해 많이 느릴 수 있습니다 (5분 이상)
                      </div>
                    )}
                    {aiDraftError && !aiDraftLoading && (
                      <div style={{ fontSize: 11, color: '#ef4444' }}>{aiDraftError}</div>
                    )}
                    {aiDraft?.draft && (
                      <div style={{ fontSize: 11.5, color: '#94a3b8', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                        {aiDraft.draft}
                      </div>
                    )}
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: aiDraft?.draft ? 'pointer' : 'not-allowed' }}>
                      <input
                        type="checkbox"
                        checked={useAiDraft}
                        disabled={!aiDraft?.draft}
                        onChange={toggleUseAiDraft}
                        style={{ accentColor: '#00d4ff', width: 14, height: 14, flexShrink: 0 }}
                      />
                      <span style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 600 }}>AI 답변 초안 사용</span>
                    </label>
                  </div>
                )}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>답변</div>
                  <textarea
                    value={qnaAnswerDraft}
                    onChange={e => setQnaAnswerDraft(e.target.value)}
                    placeholder="답변 내용을 입력하세요"
                    disabled={qnaLocked}
                    style={{ ...S.input, width: '100%', boxSizing: 'border-box', minHeight: 140, resize: 'vertical', lineHeight: 1.6, fontFamily: 'inherit', opacity: qnaLocked ? 0.6 : 1 }} />
                </div>
                {qnaLocked ? (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6, fontSize: 11, color: q.qa_result === 'rejected' ? '#ef4444' : '#10b981' }}>
                    <CheckCircle size={12} />
                    {q.qa_result === 'rejected' ? '반려 처리된 문의입니다. 답변을 수정할 수 없습니다.' : '답변이 완료된 문의입니다. 답변을 수정할 수 없습니다.'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 11, color: '#e2e8f0' }}>결과 타입</span>
                      <select
                        value={qnaResultType}
                        onChange={e => setQnaResultType(e.target.value)}
                        style={{ ...S.input, padding: '6px 10px', fontSize: 12 }}>
                        <option value="answered">답변 완료</option>
                        <option value="rejected">반려</option>
                      </select>
                    </div>
                    <button style={{ ...S.btn, background: qnaResultType === 'rejected' ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)', borderColor: qnaResultType === 'rejected' ? 'rgba(239,68,68,0.4)' : 'rgba(16,185,129,0.4)', color: qnaResultType === 'rejected' ? '#ef4444' : '#10b981' }}
                      onClick={saveQnaAnswer} disabled={!qnaAnswerDraft.trim()}>
                      <Save size={12} /> 적용
                    </button>
                  </div>
                )}
              </Card>
            )
          })()}

          {/* ════ 탭: 공지/메세지 ════ */}
          {tab === 'notice' && noticeView === 'list' && (
            <Card title="공지/메세지" icon={Megaphone} iconColor="#00d4ff"
              action={
                <button style={S.btn} onClick={startWriteNotice}>
                  <Plus size={12} /> 작성
                </button>
              }
            >
              {/* 타입 필터 */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                {['전체', '공지', '메세지'].map(t => (
                  <button key={t}
                    style={{ ...S.btn, padding: '6px 16px', background: noticeTypeFilter === t ? 'rgba(0,212,255,0.14)' : 'rgba(255,255,255,0.03)', borderColor: noticeTypeFilter === t ? 'rgba(0,212,255,0.4)' : '#1e2d3d', color: noticeTypeFilter === t ? '#00d4ff' : '#cbd5e1' }}
                    onClick={() => setNoticeTypeFilter(t)}>
                    {t}
                  </button>
                ))}
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={S.table}>
                  <thead>
                    <tr><Th>제목</Th><Th>타입</Th><Th>대상</Th><Th>상태</Th><Th>최종 수정일</Th><Th>상단 고정</Th><Th></Th><Th></Th></tr>
                  </thead>
                  <tbody>
                    {notices
                      .filter(n => noticeTypeFilter === '전체' || (n.no_type || '공지') === noticeTypeFilter)
                      .sort((a, b) => {
                        // 1) 임시저장 → 2) 상단 고정 → 3) 나머지, 그룹 내에서는 항상 no_id 내림차순
                        const tier = n => !n.no_upload ? 0 : (n.no_top ? 1 : 2)
                        const diff = tier(a) - tier(b)
                        return diff !== 0 ? diff : b.no_id - a.no_id
                      })
                      .map(n => {
                      const isModified = n.no_editreg && n.no_upreg && n.no_editreg !== n.no_upreg
                      const isPublished = !!n.no_upload
                      const displayDate = n.no_editreg || n.no_upreg || n.no_reg || ''
                      return (
                      <tr key={n.no_id}>
                        <Td style={{ color: '#ffffff', fontWeight: 500 }}>
                          {n.no_title}
                          {isModified && <span style={{ fontSize: 9, color: '#f59e0b', marginLeft: 6, fontWeight: 600 }}>*수정됨</span>}
                        </Td>
                        <Td style={{ color: '#e2e8f0', fontSize: 11 }}>{n.no_type || '공지'}</Td>
                        <Td style={{ color: '#e2e8f0', fontSize: 11 }}>{n.no_name || '전체'}</Td>
                        <Td>
                          <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, fontWeight: 600,
                            background: isPublished ? 'rgba(16,185,129,0.1)' : 'rgba(100,116,139,0.1)',
                            color:      isPublished ? '#10b981'              : '#cbd5e1' }}>
                            {isPublished ? (n.no_type === '메세지' ? '전송됨' : '업로드') : '임시저장'}
                          </span>
                        </Td>
                        <Td style={{ fontSize: 10, color: '#e2e8f0', whiteSpace: 'nowrap' }}>{displayDate}</Td>
                        <Td onClick={e => e.stopPropagation()}>
                          {n.no_type === '메세지' ? (
                            <span style={{ fontSize: 11, color: '#475569' }}>—</span>
                          ) : confirmNoticeTop === n.no_id ? (
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              <span style={{ fontSize: 10, color: '#cbd5e1' }}>{!!n.no_top ? '해제?' : '고정?'}</span>
                              <button style={{ ...S.btn, padding: '3px 8px', fontSize: 10 }} onClick={() => toggleNoticeTop(n)}>확인</button>
                              <button style={S.iconBtn} onClick={() => setConfirmNoticeTop(null)}><X size={11} color="#cbd5e1" /></button>
                            </div>
                          ) : (
                            <button style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                              onClick={() => setConfirmNoticeTop(n.no_id)} title={!!n.no_top ? '상단 고정 해제' : '상단 고정'}>
                              {!!n.no_top
                                ? <CheckCircle size={17} color="#10b981" />
                                : <XCircle size={17} color="#cbd5e1" />}
                            </button>
                          )}
                        </Td>
                        <Td>
                          <button style={S.iconBtn} title="상세보기" onClick={() => setSelectedNoticeDetail(n.no_id)}>
                            <FileText size={11} color="#00d4ff" />
                          </button>
                        </Td>
                        <Td onClick={e => e.stopPropagation()}>
                          {confirmDeleteNotice === n.no_id ? (
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              <span style={{ fontSize: 10, color: '#ef4444' }}>삭제?</span>
                              <button style={{ ...S.redBtn, padding: '3px 8px', fontSize: 10 }} onClick={() => deleteNotice(n.no_id)}>확인</button>
                              <button style={S.iconBtn} onClick={() => setConfirmDeleteNotice(null)}><X size={11} color="#cbd5e1" /></button>
                            </div>
                          ) : (
                            <button style={S.iconBtn} title="삭제" onClick={() => setConfirmDeleteNotice(n.no_id)}>
                              <Trash2 size={11} color="#ef4444" />
                            </button>
                          )}
                        </Td>
                      </tr>
                    )})}
                    {notices.length === 0 && (
                      <tr><td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: '#e2e8f0', fontSize: 12 }}>작성된 공지가 없습니다.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* 공지/메세지 상세보기 */}
          {selectedNoticeDetail && (() => {
            const n = notices.find(x => x.no_id === selectedNoticeDetail)
            if (!n) return null
            const isPublished = !!n.no_upload
            const canEdit = !(n.no_type === '메세지' && isPublished)
            return (
              <div style={S.overlay} onClick={() => setSelectedNoticeDetail(null)}>
                <div style={S.modal} onClick={e => e.stopPropagation()}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Megaphone size={14} color="#00d4ff" />
                      <span style={{ fontSize: 14, fontWeight: 600, color: '#ffffff' }}>공지/메세지 상세 정보</span>
                    </div>
                    <button style={S.iconBtn} onClick={() => setSelectedNoticeDetail(null)}><X size={13} color="#cbd5e1" /></button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
                    {[
                      ['번호', n.no_id],
                      ['타입', n.no_type || '공지'],
                      ['대상 구분', n.no_target || '전체'],
                      ['대상 이름', n.no_name || '전체'],
                      ['대상 이메일', n.u_email || '—'],
                      ['제목', n.no_title],
                      ['상태', isPublished ? (n.no_type === '메세지' ? '전송됨' : '업로드') : '임시저장'],
                      ...(n.no_type === '메세지' ? [] : [['상단 고정', !!n.no_top ? 'Y' : 'N']]),
                      ['작성일', n.no_reg || '—'],
                      ['최초 게시일', n.no_upreg || '—'],
                      ...(n.no_type === '메세지' ? [] : [['수정일', n.no_editreg || '—']]),
                    ].map(([label, value]) => (
                      <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #1e2d3d' }}>
                        <span style={{ color: '#e2e8f0' }}>{label}</span>
                        <span style={{ color: '#ffffff' }}>{value}</span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 6 }}>내용</div>
                    <div style={{ fontSize: 12, color: '#ffffff', whiteSpace: 'pre-wrap', lineHeight: 1.6, padding: '10px 12px', background: 'rgba(0,0,0,0.15)', borderRadius: 8, border: '1px solid #1e2d3d' }}>
                      {n.no_context || '—'}
                    </div>
                  </div>
                  {canEdit && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button style={S.btn} onClick={() => { setSelectedNoticeDetail(null); openNoticeDraft(n) }}>
                        <FileText size={12} /> 수정
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })()}

          {tab === 'notice' && noticeView === 'write' && (() => {
            // 태그 후보 — 키는 이메일(동명이인 구분), 라벨은 이름. 개인은 탈퇴(WITHDRAWN) 계정 제외, 호버 시 이메일 툴팁 표시
            const tagPool = noticeForm.target === '기업'
              ? companies.map(c => ({ key: c.cmp_email, label: c.cmp_name }))
              : users.filter(u => u.status !== 'WITHDRAWN').map(u => ({ key: u.email, label: u.name }))
            const isPublished = !!notices.find(n => n.no_id === editingNoticeId)?.no_upload
            const isEditing = !!editingNoticeId // 수정 시에는 타입/제목/대상 변경 불가, 내용만 수정 가능
            return (
              <Card title={editingNoticeId ? '공지 수정' : '공지 작성'} icon={Megaphone} iconColor="#00d4ff"
                action={
                  <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#ffffff' }} onClick={() => setNoticeView('list')}>
                    <ArrowLeft size={12} /> 돌아가기
                  </button>
                }
              >
                {/* 공지 제목 — 수정 시에는 변경 불가 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>공지 제목</div>
                  <input style={{ ...S.input, width: '100%', boxSizing: 'border-box', opacity: isEditing ? 0.6 : 1, cursor: isEditing ? 'not-allowed' : 'text' }}
                    placeholder="공지 제목을 입력하세요" disabled={isEditing}
                    value={noticeForm.title} onChange={e => setNoticeForm(p => ({ ...p, title: e.target.value }))} />
                </div>

                {/* 공지/메세지 타입 — 공지: 전체 고정 발송 / 메세지: 대상 지정 발송, 수정 시에는 변경 불가 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>타입</div>
                  <select style={{ ...S.input, width: '100%', opacity: isEditing ? 0.6 : 1, cursor: isEditing ? 'not-allowed' : 'pointer' }}
                    value={noticeForm.type} disabled={isEditing}
                    onChange={e => changeNoticeType(e.target.value)}>
                    <option value="공지">공지</option>
                    <option value="메세지">메세지</option>
                  </select>
                </div>

                {/* 공지 대상 / 메세지 대상 — 수정 시에는 변경 불가 */}
                {noticeForm.type !== '메세지' ? (
                  <div style={{ fontSize: 11, color: '#e2e8f0', padding: '10px 12px', background: 'rgba(0,0,0,0.1)', borderRadius: 8, border: '1px solid #1e2d3d' }}>
                    공지는 대상을 지정할 수 없으며 전체 사용자에게 발송됩니다.
                  </div>
                ) : (
                  <div style={{ opacity: isEditing ? 0.6 : 1 }}>
                    <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 8 }}>메세지 대상</div>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                      {['전체', '기업', '개인'].map(t => (
                        <button key={t} disabled={isEditing}
                          style={{ ...S.btn, padding: '6px 16px', cursor: isEditing ? 'not-allowed' : 'pointer', background: noticeForm.target === t ? 'rgba(0,212,255,0.14)' : 'rgba(255,255,255,0.03)', borderColor: noticeForm.target === t ? 'rgba(0,212,255,0.4)' : '#1e2d3d', color: noticeForm.target === t ? '#00d4ff' : '#cbd5e1' }}
                          onClick={() => setNoticeForm(p => ({ ...p, target: t, targetTags: [] }))}>
                          {t}
                        </button>
                      ))}
                    </div>
                    {/* 태그 선택 영역 */}
                    <div style={{ padding: '10px 12px', background: noticeForm.target === '전체' ? 'rgba(0,0,0,0.1)' : 'rgba(0,0,0,0.2)', borderRadius: 8, border: '1px solid #1e2d3d', minHeight: 44, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      {noticeForm.target === '전체' ? (
                        <span style={{ fontSize: 11, color: '#e2e8f0' }}>전체 선택 시 태그 선택 불필요</span>
                      ) : (
                        tagPool.map(({ key, label }) => {
                          const sel = noticeForm.targetTags.includes(key)
                          return (
                            <button key={key} title={key} disabled={isEditing} onClick={() => toggleNoticeTag(key)}
                              style={{ fontSize: 11, padding: '3px 10px', borderRadius: 20, cursor: isEditing ? 'not-allowed' : 'pointer', transition: 'all 0.12s',
                                background: sel ? 'rgba(0,212,255,0.15)' : 'rgba(255,255,255,0.04)',
                                border: `1px solid ${sel ? 'rgba(0,212,255,0.45)' : '#1e2d3d'}`,
                                color: sel ? '#00d4ff' : '#cbd5e1', fontWeight: sel ? 600 : 400 }}>
                              {label}
                            </button>
                          )
                        })
                      )}
                    </div>
                    {noticeForm.target !== '전체' && noticeForm.targetTags.length > 0 && (
                      <div style={{ fontSize: 10, color: '#e2e8f0', marginTop: 5 }}>
                        {noticeForm.targetTags.length}개 선택됨 · 중복 선택 가능
                      </div>
                    )}
                  </div>
                )}

                {/* 공지 내용 */}
                <div>
                  <div style={{ fontSize: 11, color: '#e2e8f0', marginBottom: 5 }}>공지 내용</div>
                  <textarea
                    value={noticeForm.content}
                    onChange={e => setNoticeForm(p => ({ ...p, content: e.target.value }))}
                    placeholder="공지 내용을 입력하세요"
                    style={{ ...S.input, width: '100%', boxSizing: 'border-box', minHeight: 200, resize: 'vertical', lineHeight: 1.6, fontFamily: 'inherit' }} />
                </div>

                {/* 하단 버튼 */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
                  {!isPublished && (
                    <button style={{ ...S.btn, background: 'transparent', borderColor: '#1e2d3d', color: '#ffffff' }}
                      onClick={saveNoticeDraft} disabled={!noticeForm.title.trim()}>
                      <Save size={12} /> 임시저장
                    </button>
                  )}
                  <button style={{ ...S.btn, background: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.4)', color: '#10b981' }}
                    onClick={publishNotice} disabled={!noticeForm.title.trim()}>
                    <CheckCircle size={12} /> {noticeForm.type === '메세지' ? '저장' : (isPublished ? '재등록' : '등록')}
                  </button>
                </div>
              </Card>
            )
          })()}

          </>
          )}
        </main>
      </div>

      {/* ── API 응답 토스트 — Spring DVO { success, message, data } ── */}
      {apiToast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24,
          background: '#0f1923',
          border: `1px solid ${apiToast.success ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.4)'}`,
          borderRadius: 12, padding: '13px 16px', zIndex: 99998,
          display: 'flex', alignItems: 'center', gap: 11,
          boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
          animation: 'fadeToastIn 0.25s ease',
          maxWidth: 320, minWidth: 220,
        }}>
          <div style={{
            width: 32, height: 32, borderRadius: 9, flexShrink: 0,
            background: apiToast.success ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
            border: `1px solid ${apiToast.success ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {apiToast.success
              ? <CheckCircle size={15} color="#10b981" />
              : <XCircle size={15} color="#ef4444" />}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, color: apiToast.success ? '#10b981' : '#ef4444', fontWeight: 600, marginBottom: 2 }}>
              {apiToast.success ? '처리 완료' : '처리 실패'}
            </div>
            <div style={{ fontSize: 12, color: '#ffffff', fontWeight: 500 }}>{apiToast.message}</div>
          </div>
          <button
            onClick={() => setApiToast(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, flexShrink: 0, display: 'flex', alignItems: 'center' }}>
            <X size={12} color="#cbd5e1" />
          </button>
        </div>
      )}

      {/* ── 이메일 발송 토스트 ── */}
      {emailNotif && (
        <div style={{
          position: 'fixed', bottom: apiToast ? 88 : 24, right: 24,
          background: '#0f1923',
          border: `1px solid ${emailNotif.auto ? 'rgba(239,68,68,0.4)' : 'rgba(16,185,129,0.35)'}`,
          borderRadius: 12, padding: '14px 18px', zIndex: 99999,
          display: 'flex', alignItems: 'center', gap: 12,
          boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
          animation: 'fadeToastIn 0.3s ease',
          maxWidth: 340, transition: 'bottom 0.2s ease',
        }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, background: emailNotif.auto ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)', border: `1px solid ${emailNotif.auto ? 'rgba(239,68,68,0.3)' : 'rgba(16,185,129,0.3)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Mail size={15} color={emailNotif.auto ? '#ef4444' : '#10b981'} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: '#ffffff', fontWeight: 600, marginBottom: 3 }}>
              {emailNotif.auto ? '⚠ 자동 잠금 ' : '완료'}
            </div>
            <div style={{ fontSize: 11, color: '#e2e8f0' }}>
              {emailNotif.name} · {emailNotif.auto ? '계정 자동 잠금 안내' : '계정 잠금'}
            </div>
            <div style={{ fontSize: 10, color: '#e2e8f0', fontFamily: 'Share Tech Mono', marginTop: 1 }}>{emailNotif.email}</div>
          </div>
        </div>
      )}
    </div>
  )
}


