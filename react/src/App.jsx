import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  Eye, LayoutDashboard, Monitor, FileText,
  Car, Settings, BarChart3, Bell, Search, User,
  LogOut, Building2, ChevronDown, Map, Lock, Edit3, MessageCircle,ScanFace,
  ToggleLeft, ToggleRight, Megaphone,
} from 'lucide-react'
import './App.css'

import { logout, refreshToken as refreshTokenApi } from './api/Auth'
import { cameraApi, myPageApi, notificationApi } from './api'
import { resolveImageUrl } from './utils/profileImage'
import NotificationModal from './components/NotificationModal'
import AccountEditModal from './components/AccountEditModal'
import QnaModal from './components/QnaModal'
import Landing           from './pages/Landing'
import Login             from './pages/Login'
import Dashboard         from './pages/Dashboard'
import Monitoring        from './pages/Monitoring'
import EventLog          from './pages/EventLog'
import NotificationSettingsPage from './pages/NotificationSettingsPage'
import VehicleManagement from './pages/VehicleManagement'
import SettingsPage      from './pages/Settings'
import Reports           from './pages/Reports'
import MyPage            from './pages/MyPage'
import NotificationList  from './pages/NotificationList'
import NoticeBoard       from './pages/NoticeBoard'
import AdminPage         from './pages/Admin'
import MapPage           from './pages/MapPage'
import FaceManagement    from './pages/FaceManagement'

// 요금제 순서: Basic < Pro < Enterprise
const TIER_ORDER = { Basic: 0, Pro: 1, Enterprise: 2 }

const NAV_ITEMS = [
  { key: 'dashboard',  icon: LayoutDashboard, label: '대시보드',       title: '시스템 현황 대시보드', Page: Dashboard,         minTier: 'Basic' },
  { key: 'monitoring', icon: Monitor,         label: '실시간 모니터링', title: '실시간 CCTV 모니터링', Page: Monitoring,        minTier: 'Basic' },
  { key: 'eventlog',   icon: FileText,        label: '이벤트 로그',    title: '이벤트 로그',           Page: EventLog,          minTier: 'Basic' },
  {
    key: 'notificationSettings', icon: Bell, label: '알림 설정', title: '알림 설정', Page: NotificationSettingsPage, minTier: 'Basic',
    // Pro/Enterprise는 시스템 설정 > 알림 설정 탭에서 사용 — 사이드바에는 개인(Basic) 계정에만 노출
    visible: (user) => !user || TIER_ORDER[user.tier] < TIER_ORDER['Pro'],
  },
  {
    key: 'vehicle', icon: Car, label: '차량 통합 관리', title: '차량 통합 관리', Page: VehicleManagement, minTier: 'Basic',
    visible: (user, cameras) => cameras.some(c => c.cameraType === 'parking'),
  },
  {
    key: 'faces', icon: ScanFace, label: '출입 인물 관리', title: '출입 인물 관리 (안면 인식)', Page: FaceManagement, minTier: 'Basic',
    visible: (user, cameras) => cameras.some(c => c.cameraType === 'entrance'),
  },
  {
    key: 'settings', icon: Settings, label: '시스템 설정', title: '시스템 설정', Page: SettingsPage, minTier: 'Pro',
    visible: (user) => !user || TIER_ORDER[user.tier] >= TIER_ORDER['Pro'],
  },
  {
    key: 'reports', icon: BarChart3, label: '통계 리포트', title: '통계 리포트', Page: Reports, minTier: 'Pro',
    visible: (user) => !user || TIER_ORDER[user.tier] >= TIER_ORDER['Pro'],
  },
]

// 지도마크 섹션 (Pro 이상 전용)
const MAP_ITEM = { key: 'map', icon: Map, label: '지도', title: '지도 관리', Page: MapPage, minTier: 'Pro' }

export default function App() {
  // view: 'landing' | 'login' | 'app' | 'admin'
  const [view, setView]           = useState('landing')
  const [user, setUser]           = useState(null)
  const [cameras, setCameras]     = useState([])
  const [activeKey, setActiveKey] = useState(NAV_ITEMS[0].key)
  const [settingsAlertTabSignal, setSettingsAlertTabSignal] = useState(0)
  const [showMyPage, setShowMyPage] = useState(false)
  const [showNotifList, setShowNotifList] = useState(false)
  const [showNoticeBoard, setShowNoticeBoard] = useState(false)
  const [time, setTime]           = useState(new Date())
  const [search, setSearch]       = useState('')
  const [showUserMenu, setShowUserMenu] = useState(false)
  const [dropdownPos, setDropdownPos]   = useState({ top: 0, right: 0 })
  const [showAccountEdit, setShowAccountEdit] = useState(false)
  const [showQna, setShowQna]         = useState(false)
  const [mapEventOverlay, setMapEventOverlay] = useState(false)
  const [focusCameraId, setFocusCameraId] = useState(null)
  const userMenuRef  = useRef(null)

  // 알림 모달 상태
  const [showNotif, setShowNotif]     = useState(false)
  const [notifAnchor, setNotifAnchor] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [liveNotifs, setLiveNotifs]   = useState([])
  const notifBtnRef = useRef(null)

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  // ── SSE 실시간 알림 연결 ──
  // EventSource는 브라우저가 자동 재연결을 시도하지만, 매번 최초 연결 시점의 토큰을 그대로 재사용한다.
  // access token이 만료된 뒤에는 재연결 시도가 계속 401로 실패하며 조용히 끊긴 채로 남는다.
  // 그래서 연결이 끊기면 직접 close 후, refresh 토큰으로 access token을 재발급받아 새 토큰으로 재연결한다.
  useEffect(() => {
    if (!user) return

    let closed = false
    let es = null
    let retryTimer = null
    let refreshing = false

    const getTokens = () => JSON.parse(localStorage.getItem('tokens') ?? '{}')

    const connect = () => {
      if (closed) return
      const token = getTokens()?.accessToken
      if (!token) return

      const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
      es = new EventSource(`${base}/api/notifications/stream?token=${encodeURIComponent(token)}`)

      // 백엔드가 event: notification 이름으로 보내므로 addEventListener로 받아야 함 (onmessage는 기본 message 이벤트만 수신)
      es.addEventListener('notification', (e) => {
        try {
          const notif = JSON.parse(e.data)
          setLiveNotifs(prev => {
            const idx = prev.findIndex(n => n.id === notif.id)
            if (idx !== -1) {
              // 동일 알림 재수신 (30초 dedup 윈도우 내 재감지로 duplicateCount만 갱신된 경우) - 배지는 증가시키지 않음
              const next = [...prev]
              next[idx] = notif
              return next
            }
            // 신규 알림일 때만 배지 카운트 증가 - duplicateCount>1이면 새로고침 전에 받았던
            // 알림의 dedup 재전송이라(서버 안읽음 집계에 이미 포함) 목록에만 넣고 배지는 올리지 않음
            if (!(notif.duplicateCount > 1)) {
              setUnreadCount(c => c + 1)
            }
            return [notif, ...prev]
          })
        } catch {
          console.warn('SSE 메시지 파싱 실패:', e.data)
        }
      })

      es.onerror = async () => {
        es?.close()
        if (closed || refreshing) return

        refreshing = true
        try {
          const stored = getTokens()
          const res = await refreshTokenApi(stored.refreshToken)
          const { data } = res.data
          if (data?.accessToken) {
            localStorage.setItem('tokens', JSON.stringify({ ...stored, accessToken: data.accessToken, refreshToken: data.refreshToken }))
          }
        } catch (err) {
          console.warn('SSE 재연결용 토큰 갱신 실패:', err)
        } finally {
          refreshing = false
        }

        if (!closed) retryTimer = setTimeout(connect, 3000)
      }
    }

    connect()
    return () => {
      closed = true
      clearTimeout(retryTimer)
      es?.close()
    }
  }, [user])

  // 카메라 목록 (메뉴 가시성 판단용)
  useEffect(() => {
    if (view === 'app') cameraApi.getAll().then(setCameras).catch(() => setCameras([]))
  }, [view])

  // 지도 위 이벤트 위치 표시 토글 - 알림 설정과 동일한 저장소(임의 타입 키)에 저장
  useEffect(() => {
    if (view !== 'app') return
    notificationApi.getSettings()
      .then(list => setMapEventOverlay(!!list.find(s => s.notificationType === 'MAP_EVENT_OVERLAY')?.enabled))
      .catch(() => {})
  }, [view])

  const handleToggleMapEventOverlay = () => {
    const next = !mapEventOverlay
    setMapEventOverlay(next)
    notificationApi.updateSettings({ MAP_EVENT_OVERLAY: next }).catch(() => setMapEventOverlay(!next))
  }

  const handleLogin = (userData) => {
    setUser(userData)
    if (userData.isAdmin) {
      setView('admin')
    } else {
      setView('app')
      setActiveKey(NAV_ITEMS[0].key)
      setShowMyPage(false)
      setShowNotifList(false)
      setShowNoticeBoard(false)
      // 로그인 데이터엔 프로필 사진·전화번호가 없으므로 실제 계정 정보에서 보강
      myPageApi.getProfile().then(profile => {
        if (profile) setUser(prev => prev ? { ...prev, profileImageUrl: profile.profileImageUrl, phone: profile.phone } : prev)
      }).catch(() => {})
      // 배지 초기값 - SSE는 접속 이후 새 알림만 알려주므로, 로그인 시점에 이미 쌓여있던 안읽음 개수는 API로 로드해야 함
      notificationApi.getUnreadCount().then(setUnreadCount).catch(() => {})
    }
  }

  // 계정수정 모달 저장 → 헤더 아바타·SMS 알림 설정 등에 바로 반영
  const handleProfileSaved = (updated) => {
    setUser(prev => prev ? { ...prev, name: updated.nickname, email: updated.email, phone: updated.phone, profileImageUrl: updated.profileImageUrl } : prev)
  }

  const handleLogout = async () => {
    try { await logout() } catch {}
    localStorage.removeItem('tokens')
    setUser(null)
    setView('landing')
    setShowUserMenu(false)
    setActiveKey(NAV_ITEMS[0].key)
    setShowMyPage(false)
    setShowNotifList(false)
    setShowNoticeBoard(false)
    setShowNotif(false)
    setLiveNotifs([])
    setUnreadCount(0)
  }

  // 요금제 + 카메라 유형에 따라 표시할 메뉴 필터
  const visibleNavItems = NAV_ITEMS.filter(item => {
    const tierOk = !user || TIER_ORDER[user.tier] >= TIER_ORDER[item.minTier]
    const visOk  = !item.visible || item.visible(user, cameras)
    return tierOk && visOk
  })

  // 잠긴 메뉴도 표시 (Lock 아이콘으로 구분)
  const allDisplayNavItems = NAV_ITEMS.filter(item =>
    !item.visible || item.visible(user, cameras)
  )

  // 지도마크 메뉴: Pro 이상만 표시
  const showMapItem = !user || TIER_ORDER[user.tier] >= TIER_ORDER[MAP_ITEM.minTier]

  const allNavItems = showMapItem ? [...visibleNavItems, MAP_ITEM] : visibleNavItems

  const handleNavClick = (key) => {
    const item = NAV_ITEMS.find(i => i.key === key)
    if (item && user && TIER_ORDER[user.tier] < TIER_ORDER[item.minTier]) return
    setActiveKey(key)
    setShowMyPage(false)
    setShowNotifList(false)
    setShowNoticeBoard(false)
  }

  const effectiveItem = allNavItems.find(i => i.key === activeKey) ?? visibleNavItems[0]

  const handleMyPageClick = () => {
    setShowMyPage(true)
    setShowNotifList(false)
    setShowNoticeBoard(false)
    setShowUserMenu(false)
  }

  // 알림 모달 → 알림 설정으로 이동. Basic은 사이드바 전용 "알림 설정" 메뉴로, Pro/Enterprise는
  // 그 메뉴가 사이드바에 없고(NAV_ITEMS[notificationSettings].visible이 Pro 이상을 걸러냄) "시스템 설정 >
  // 알림 설정" 탭으로 대신 제공되므로 'notificationSettings' 키로 보내면 effectiveItem이 못 찾아
  // 조용히 대시보드로 떨어지는 문제가 있었다 - 티어에 따라 목적지를 분기한다.
  const handleNavigateSettings = () => {
    const hasStandaloneNotifSettings = visibleNavItems.some(i => i.key === 'notificationSettings')
    if (hasStandaloneNotifSettings) {
      setActiveKey('notificationSettings')
    } else {
      setSettingsAlertTabSignal(n => n + 1)
      setActiveKey('settings')
    }
    setShowMyPage(false)
    setShowNotifList(false)
    setShowNoticeBoard(false)
    setShowNotif(false)
  }

  // 알림 모달 → "전체 알림 보기" 클릭 시 전체 목록 페이지로 이동
  const handleViewAllNotifications = () => {
    setShowNotifList(true)
    setShowMyPage(false)
    setShowNoticeBoard(false)
  }

  // 계정 메뉴 → "공지/메세지" 클릭 시 공지/메세지 페이지로 이동
  const handleViewNoticeBoard = () => {
    setShowNoticeBoard(true)
    setShowMyPage(false)
    setShowNotifList(false)
  }

  if (view === 'landing') return <Landing onGoToLogin={() => setView('login')} />
  if (view === 'login')   return <Login onLogin={handleLogin} onBack={() => setView('landing')} />
  if (view === 'admin')   return <AdminPage user={user} onLogout={handleLogout} liveNotifs={liveNotifs} />

  const fmtDate = time.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' })
  const fmtTime = time.toLocaleTimeString('ko-KR', { hour12: false })
  const pageTitle   = showNotifList ? '전체 알림' : showNoticeBoard ? '공지/메세지' : showMyPage ? '마이페이지' : effectiveItem.title
  const PageComponent = (showMyPage || showNotifList || showNoticeBoard) ? null : effectiveItem.Page

  return (
    <div className="app">
      {/* ── 사이드바 ── */}
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-icon">
            <Eye size={22} color="#00d4ff" />
            <div className="logo-ring" />
          </div>
          <div className="logo-text">
            <span className="logo-main">SmartEye</span>
            <span className="logo-sub">CCTV Platform</span>
          </div>
        </div>

        <div className="nav-section-label">메인 메뉴</div>
        <nav className="nav">
          {allDisplayNavItems.map((item) => {
            const locked   = !!user && TIER_ORDER[user.tier] < TIER_ORDER[item.minTier]
            const isActive = !showMyPage && !showNotifList && !showNoticeBoard && effectiveItem?.key === item.key
            return (
              <button
                key={item.key}
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => handleNavClick(item.key)}
                title={locked ? `${item.minTier} 플랜 이상 사용 가능` : item.label}
                style={{ opacity: locked ? 0.4 : 1, cursor: locked ? 'not-allowed' : 'pointer' }}
              >
                <item.icon size={16} />
                <span>{item.label}</span>
                {locked
                  ? <Lock size={10} color="#334155" style={{ marginLeft: 'auto' }} />
                  : isActive && <div className="nav-indicator" />
                }
              </button>
            )
          })}
        </nav>

        {/* ── 지도마크 섹션 (Pro 이상) ── */}
        {showMapItem && (
          <div style={{ padding: '0 8px', borderTop: '1px solid var(--border)' }}>
            <div className="nav-section-label" style={{ paddingTop: 10 }}>지도마크</div>
            {(() => {
              const isActive = !showMyPage && !showNotifList && !showNoticeBoard && effectiveItem?.key === MAP_ITEM.key
              return (
                <button
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => { setActiveKey(MAP_ITEM.key); setShowMyPage(false); setShowNotifList(false); setShowNoticeBoard(false) }}
                  title={MAP_ITEM.label}
                >
                  <MAP_ITEM.icon size={16} />
                  <span>{MAP_ITEM.label}</span>
                  {isActive && <div className="nav-indicator" />}
                </button>
              )
            })()}
          </div>
        )}

        <div style={{ padding: '8px 8px 0', borderTop: '1px solid var(--border)' }}>
          <div className="nav-section-label" style={{ paddingTop: 10 }}>계정</div>
          <button
            className={`nav-item ${showMyPage ? 'active' : ''}`}
            onClick={handleMyPageClick}
          >
            <Building2 size={16} />
            <span>마이페이지</span>
            {showMyPage && <div className="nav-indicator" />}
          </button>
        </div>

        <div className="sidebar-bottom">
          <div className="status-indicator" style={{ cursor: 'default' }}>
            <div className="status-dot" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="status-text" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.company}
              </div>
              <div className="status-sub">{user?.tier} 플랜 · {user?.name}</div>
            </div>
          </div>
        </div>
      </aside>

      {/* ── 메인 영역 ── */}
      <main className="main">
        <header className="header">
          <div className="header-left">
            <div className="page-title">{pageTitle}</div>
            <div className="header-time">
              <span className="date-str">{fmtDate}</span>
              <span className="time-str">{fmtTime}</span>
            </div>
          </div>
          <div className="header-right">
            <div className="search-box">
              <Search size={13} color="#64748b" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="카메라, 번호판 검색…"
              />
            </div>

            {/* 알림 버튼 */}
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

            {/* 사용자 메뉴 */}
            <div style={{ position: 'relative' }} ref={userMenuRef}>
              <button
                className="user-menu-btn"
                onClick={() => {
                  if (!showUserMenu && userMenuRef.current) {
                    const rect = userMenuRef.current.getBoundingClientRect()
                    setDropdownPos({ top: rect.bottom + 6, right: window.innerWidth - rect.right })
                  }
                  setShowUserMenu(v => !v)
                }}
              >
                <div className="avatar" style={{ width: 28, height: 28, background: user?.profileImageUrl ? `url(${resolveImageUrl(user.profileImageUrl)}) center/cover` : undefined }}>
                  {!user?.profileImageUrl && <User size={13} />}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.3 }}>
                  <span style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 500 }}>{user?.name}</span>
                  <span style={{ fontSize: 11, color: '#64748b' }}>{user?.role}</span>
                </div>
                <ChevronDown size={12} color="#475569" style={{ transform: showUserMenu ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
              </button>

              {showUserMenu && createPortal(
                <div className="user-dropdown" style={{ position: 'fixed', top: dropdownPos.top, right: dropdownPos.right, left: 'auto', zIndex: 9999 }}>
                  <div className="user-dropdown-header">
                    <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 600 }}>{user?.company}</div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>{user?.email}</div>
                  </div>
                  <button className="user-dropdown-item" onClick={handleMyPageClick}>
                    <Building2 size={13} /> 마이페이지
                  </button>
                  <button
                    className="user-dropdown-item"
                    onClick={() => { setShowAccountEdit(true); setShowUserMenu(false) }}
                  >
                    <Edit3 size={13} /> 계정 수정
                  </button>
                  <button
                    className="user-dropdown-item"
                    onClick={() => { setShowQna(true); setShowUserMenu(false) }}
                  >
                    <MessageCircle size={13} /> 1:1 문의하기
                  </button>
                  <button
                    className="user-dropdown-item"
                    onClick={() => { handleViewAllNotifications(); setShowUserMenu(false) }}
                  >
                    <Bell size={13} /> 전체 알림 보기
                  </button>
                  <button
                    className="user-dropdown-item"
                    onClick={() => { handleViewNoticeBoard(); setShowUserMenu(false) }}
                  >
                    <Megaphone size={13} /> 공지/메세지
                  </button>
                  <div
                    className="user-dropdown-item"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'default' }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Map size={13} /> 지도에 이벤트 위치 표시
                    </span>
                    <button
                      onClick={handleToggleMapEventOverlay}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                    >
                      {mapEventOverlay
                        ? <ToggleRight size={22} color="#10b981" />
                        : <ToggleLeft size={22} color="#475569" />
                      }
                    </button>
                  </div>
                  <div className="user-dropdown-divider" />
                  <button className="user-dropdown-item danger" onClick={handleLogout}>
                    <LogOut size={13} /> 로그아웃
                  </button>
                </div>,
                document.body
              )}
            </div>
          </div>
        </header>

        {showNotifList
          ? <NotificationList onNavigateCamera={() => { setActiveKey('monitoring'); setShowNotifList(false) }} />
          : showNoticeBoard
          ? <NoticeBoard />
          : showMyPage
          ? <MyPage user={user} onOpenQna={() => setShowQna(true)} onNavigateCamera={(cameraId) => { setFocusCameraId(cameraId); setActiveKey('monitoring'); setShowMyPage(false) }} />
          : <PageComponent
              user={user}
              {...(PageComponent === MapPage ? { showEventOverlay: mapEventOverlay, onNavigateCamera: () => setActiveKey('monitoring') } : {})}
              {...(PageComponent === Monitoring ? { focusCameraId, onFocusCameraHandled: () => setFocusCameraId(null) } : {})}
              {...(PageComponent === SettingsPage ? { alertTabSignal: settingsAlertTabSignal } : {})}
            />
        }
      </main>

      {/* 드롭다운 외부 클릭 닫기 */}
      {showUserMenu && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9998 }} onClick={() => setShowUserMenu(false)} />
      )}

      {/* 알림 모달 */}
      <NotificationModal
        isOpen={showNotif}
        anchorRect={notifAnchor}
        onClose={() => setShowNotif(false)}
        onUnreadCountChange={setUnreadCount}
        liveNotifs={liveNotifs}
        onNavigateCamera={() => {
          setActiveKey('monitoring')
          setShowMyPage(false)
          setShowNotifList(false)
          setShowNotif(false)
        }}
        onNavigateSettings={handleNavigateSettings}
      />

      {/* 계정 수정 모달 */}
      {showAccountEdit && (
        <AccountEditModal onClose={() => setShowAccountEdit(false)} onSaved={handleProfileSaved} onWithdrawn={handleLogout} />
      )}

      {/* 1:1 문의하기 모달 */}
      {showQna && <QnaModal onClose={() => setShowQna(false)} />}
    </div>
  )
}
