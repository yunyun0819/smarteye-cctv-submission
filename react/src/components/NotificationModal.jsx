import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  X, Bell, AlertTriangle, Car, Flame, Settings, BellOff, HeartPulse, List,
} from 'lucide-react'
import { api } from '../api/Http'
import NotificationDetailModal from './NotificationDetailModal'
import './NotificationModal.css'

// ── 개발용 mock 알림 데이터 (API 미연결 상태에서 UI 확인용) ──
const MOCK_NOTIFICATIONS = [
  {
    id: 1,
    type: 'intrusion',
    title: '무단 침입 감지',
    message: 'B동 정문 카메라에서 야간 무단 침입이 감지되었습니다.',
    thumbnail: null,
    cameraId: 1,
    isRead: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 2).toISOString(), // 2분 전
  },
  {
    id: 2,
    type: 'vehicle',
    title: '블랙리스트 차량 감지',
    message: '주차장 입구에서 블랙리스트 차량(12가3456)이 감지되었습니다.',
    thumbnail: null,
    cameraId: 2,
    isRead: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(), // 15분 전
  },
  {
    id: 3,
    type: 'fire',
    title: '화재 감지 경보',
    message: '3층 서버실 카메라에서 연기가 감지되었습니다. 즉시 확인이 필요합니다.',
    thumbnail: null,
    cameraId: 3,
    isRead: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60).toISOString(), // 1시간 전
  },
  {
    id: 4,
    type: 'system',
    title: '카메라 연결 끊김',
    message: 'A동 옥상 카메라(CAM-07)의 연결이 끊겼습니다.',
    thumbnail: null,
    cameraId: 7,
    isRead: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(), // 3시간 전
  },
  {
    id: 5,
    type: 'intrusion',
    title: '야간 움직임 감지',
    message: '창고 구역 카메라에서 야간 움직임이 감지되었습니다.',
    thumbnail: null,
    cameraId: 5,
    isRead: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(), // 5시간 전
  },
]

// ── 카테고리 탭 목록 (emergency는 낙상/발작 등 응급 계열 타입을 한 탭으로 묶음) ──
// 전체 알림 목록 페이지(NotificationList)에서도 동일 분류 기준을 재사용
export const CATEGORIES = [
  { id: 'all',       label: '전체'   },
  { id: 'emergency', label: '응급',   types: ['fall', 'seizure', 'prolonged_fall', 'unconscious'] },
  { id: 'intrusion', label: '침입',   types: ['intrusion', 'blacklist_person'] },
  { id: 'vehicle',   label: '차량',   types: ['vehicle', 'blacklist_vehicle'] },
  { id: 'fire',      label: '화재',   types: ['fire'] },
  { id: 'system',    label: '시스템', types: ['system', 'abnormal', 'person', 'severity_alert'] },
]

// 타입만으로 분류가 애매한 알림(system/abnormal/person/severity_alert 등)은
// 제목·내용에 포함된 단어로 재분류한다 (예: 심각도 알림 "침입 감지" → 침입 탭)
// 낙상/발작 등 이미 확실한 타입(emergency/intrusion/vehicle/fire)은 그대로 유지
export function classifyCategory(notif) {
  const typeCategory = CATEGORIES.find(c => c.id !== 'all' && c.types?.includes(notif.type))?.id
  if (typeCategory && typeCategory !== 'system') return typeCategory

  const text = `${notif.title ?? ''} ${notif.message ?? ''}`
  if (text.includes('응급')) return 'emergency'
  if (text.includes('침입')) return 'intrusion'
  if (text.includes('차량')) return 'vehicle'
  if (text.includes('화재')) return 'fire'
  return 'system'
}

// 알림 타입별 fallback 아이콘 매핑
const TYPE_ICON = {
  intrusion:         AlertTriangle,
  vehicle:           Car,
  fire:              Flame,
  system:            Settings,
  fall:              HeartPulse,
  seizure:           HeartPulse,
  prolonged_fall:    HeartPulse,
  unconscious:       HeartPulse,
  blacklist_person:  AlertTriangle,
  blacklist_vehicle: Car,
}

/**
 * NotificationModal
 * @param {boolean}  isOpen             - 모달 열림 여부
 * @param {DOMRect}  anchorRect         - 벨 버튼의 위치 정보 (모달 위치 계산용)
 * @param {function} onClose            - 모달 닫기 핸들러
 * @param {function} onNavigateCamera   - 카메라 화면으로 이동 핸들러 (cameraId 전달)
 * @param {function} onUnreadCountChange - 미읽음 수 변경 시 부모(App)에 전달 (배지 연동)
 * @param {Array}    liveNotifs         - App.jsx SSE에서 실시간 수신된 새 알림 목록
 * @param {boolean}  showCategories     - 카테고리 탭(응급/침입/차량/화재/시스템) 노출 여부 - 관리자 알림 피드는
 *                                        전부 계정 관리 이벤트(system)뿐이라 구분 탭이 필요 없어 숨김 (기본 true)
 * @param {boolean}  showSettingsButton - 알림 설정(톱니바퀴) 버튼 노출 여부 - 관리자 알림 피드는 토글 설정이
 *                                        연결되어 있지 않으므로 숨김 (기본 true)
 * @param {function}  onNavigateList     - 전달 시 설정 버튼 자리에 "전체 알림 보기" 버튼을 대신 표시 (관리자 전용 전체 목록 페이지 이동용)
 * @param {boolean}  showDetail         - 카드 클릭 시 상세 모달 오픈 여부 - 관리자 알림 피드는 계정 관리 이벤트라
 *                                        상세보기가 불필요해 숨김 (기본 true)
 */
export default function NotificationModal({ isOpen, anchorRect, onClose, onNavigateCamera, onUnreadCountChange, liveNotifs = [], onNavigateSettings, showCategories = true, showSettingsButton = true, onNavigateList, showDetail = true }) {
  // 전체 알림 목록 (카테고리 필터 전 원본)
  const [notifications, setNotifications] = useState([])
  // 현재 선택된 카테고리 탭
  const [activeTab, setActiveTab] = useState('all')
  // API 로딩 상태
  const [loading, setLoading] = useState(false)
  // 상세 모달에 표시 중인 알림 (null이면 상세 모달 닫힘)
  const [selectedNotif, setSelectedNotif] = useState(null)

  const [loadError, setLoadError] = useState(false)

  const modalRef = useRef(null)

  // 배지 수는 여기서 로컬 목록으로부터 다시 계산하지 않는다 — 드롭다운은 최근 10건만 불러오므로
  // 안읽음이 10건을 넘으면 실제보다 적은 수로 배지가 줄어드는 버그가 있었다.
  // 대신 실제로 읽음/삭제/모두읽음 처리가 일어난 시점에만 부모(App.jsx의 setUnreadCount)에 증감을 반영한다.

  // ── 모달이 열릴 때마다 알림 목록 API 호출 ──
  useEffect(() => {
    if (!isOpen) return
    fetchNotifications()
  }, [isOpen])

  // 알림 목록 조회 (Authorization 헤더는 Auth.jsx 인터셉터가 자동 첨부)
  // REST fetch 후 SSE로 이미 받은 알림과 병합 (중복 제거)
  // 개발 모드(API 미연결)에서만 MOCK_NOTIFICATIONS로 fallback — 운영에서는 실사용자에게
  // 가짜 침입/화재 알림이 뜨면 안 되므로 빈 목록 + 에러 상태로 처리한다.
  const fetchNotifications = async () => {
    setLoading(true)
    setLoadError(false)

    // 토큰 없으면 API 호출 생략 (401 → 인터셉터 → 새로고침 루프 방지)
    const hasToken = !!JSON.parse(localStorage.getItem('tokens') ?? '{}')?.accessToken
    if (!hasToken) {
      if (import.meta.env.DEV) {
        setNotifications(MOCK_NOTIFICATIONS)
      } else {
        setNotifications([])
      }
      setLoading(false)
      return
    }

    try {
      // 드롭다운은 최근 10건만 표시 (전체 목록은 계정 메뉴의 "전체 알림 보기" → 별도 페이지에서 20건씩 페이지네이션)
      const res = await api.get('/api/notifications', { params: { limit: 10 } })
      // 백엔드는 boolean 필드 isRead를 JSON에서 read로 직렬화하므로 isRead로 맞춰줌
      const fetched = (res.data?.data ?? []).map(n => ({ ...n, isRead: n.isRead ?? n.read }))

      // SSE로 받은 알림 중 REST 응답에 없는 것만 앞에 추가 (중복 방지)
      const fetchedIds = new Set(fetched.map(n => n.id))
      const onlyFromSSE = liveNotifs
        .filter(n => !fetchedIds.has(n.id))
        .map(n => ({ ...n, isRead: n.isRead ?? n.read, _isNew: true })) // 신규 표시 플래그

      setNotifications([...onlyFromSSE, ...fetched])
    } catch {
      if (import.meta.env.DEV) {
        console.warn('알림 API 미연결 — mock 데이터로 대체')
        setNotifications(MOCK_NOTIFICATIONS)
      } else {
        console.error('알림 목록 조회 실패')
        setNotifications([])
        setLoadError(true)
      }
    } finally {
      setLoading(false)
    }
  }

  // ── 모달이 열린 상태에서 SSE 알림 실시간 반영 (신규 추가 + 기존 알림 dedup 갱신) ──
  useEffect(() => {
    if (!isOpen || liveNotifs.length === 0) return

    setNotifications(prev => {
      const byId = new Map(prev.map(n => [n.id, n]))
      const brandNew = []
      let updated = false

      for (const raw of liveNotifs) {
        const notif = { ...raw, isRead: raw.isRead ?? raw.read }
        if (byId.has(notif.id)) {
          // 동일 알림 재수신 (30초 dedup 윈도우 내 재감지) - 새 카드를 추가하지 않고 기존 카드 내용만 갱신
          byId.set(notif.id, { ...byId.get(notif.id), ...notif })
          updated = true
        } else {
          brandNew.push({ ...notif, _isNew: true }) // 하이라이트 애니메이션용 플래그
        }
      }

      if (!updated && brandNew.length === 0) return prev
      const merged = prev.map(n => byId.get(n.id) ?? n)
      return [...brandNew, ...merged]
    })
  }, [liveNotifs, isOpen])

  // 토큰 존재 여부 — 없으면 API 호출 생략하고 로컬 상태만 업데이트
  // (토큰 없이 API 호출 시 401 → 인터셉터 → 새로고침 루프 방지)
  const hasToken = !!JSON.parse(localStorage.getItem('tokens') ?? '{}')?.accessToken

  // 카테고리 필터링 — API 재호출 없이 프론트에서 처리 (카테고리 탭을 숨긴 경우 전체 목록 그대로 사용)
  const filtered = !showCategories || activeTab === 'all'
    ? notifications
    : notifications.filter(n => classifyCategory(n) === activeTab)

  // 읽지 않은 알림 수 (헤더 배지용)
  const unreadCount = notifications.filter(n => !n.isRead).length

  // ── 카드 클릭: 읽음 처리 API → 상세 모달 오픈 (모니터링 이동은 상세 모달의 버튼에서) ──
  const handleCardClick = async (notif) => {
    if (!notif.isRead) {
      // 로컬 상태 먼저 업데이트 (토큰 있을 때만 API 호출)
      setNotifications(prev =>
        prev.map(n => n.id === notif.id ? { ...n, isRead: true } : n)
      )
      // 헤더 배지는 전체 안읽음 수 기준이므로 로컬 목록(최근 10건)에서 다시 세지 않고 1건만 차감
      onUnreadCountChange?.(c => Math.max(0, c - 1))
      if (hasToken) {
        try {
          await api.patch(`/api/notifications/${notif.id}/read`)
        } catch (err) {
          console.error('읽음 처리 실패:', err)
        }
      }
    }
    if (showDetail) {
      setSelectedNotif({ ...notif, isRead: true })
    }
  }

  // ── 모두읽음: read-all API 호출 → 전체 카드 opacity 낮춤 ──
  const handleReadAll = async () => {
    // 로컬 상태 먼저 업데이트 (토큰 있을 때만 API 호출)
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
    onUnreadCountChange?.(0)
    if (hasToken) {
      try {
        await api.patch('/api/notifications/read-all')
      } catch (err) {
        console.error('모두 읽음 처리 실패:', err)
      }
    }
  }

  // ── 삭제(X): delete API 호출 → 카드 제거 ──
  const handleDelete = async (e, id) => {
    e.stopPropagation() // 카드 클릭 이벤트 방지
    const target = notifications.find(n => n.id === id)
    // 로컬 상태 먼저 제거 (토큰 있을 때만 API 호출)
    setNotifications(prev => prev.filter(n => n.id !== id))
    if (target && !target.isRead) {
      onUnreadCountChange?.(c => Math.max(0, c - 1))
    }
    if (hasToken) {
      try {
        await api.delete(`/api/notifications/${id}`)
      } catch (err) {
        console.error('알림 삭제 실패:', err)
      }
    }
  }

  // 모달 외부 클릭 시 닫기 (상세 모달이 열려있으면 그 안 클릭은 무시 — 별도 포탈이라 modalRef 밖으로 잡힘)
  useEffect(() => {
    if (!isOpen) return
    const handleOutside = (e) => {
      if (e.target.closest('.notif-detail-guard')) return
      if (modalRef.current && !modalRef.current.contains(e.target)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [isOpen, onClose])

  if (!isOpen) return null

  // 벨 버튼 위치 기준으로 모달 위치 계산
  const top   = anchorRect ? anchorRect.bottom + 8 : 60
  const right = anchorRect ? window.innerWidth - anchorRect.right : 20

  return (
    <>
      {createPortal(
        <div
          ref={modalRef}
          className="notif-modal"
          style={{ top, right }}
        >
          {/* ── 헤더 ── */}
          <div className="notif-modal__header">
            <div className="notif-modal__title">
              <Bell size={14} />
              <span>알림</span>
              {/* 읽지 않은 알림이 있을 때만 배지 표시 */}
              {unreadCount > 0 && (
                <span className="notif-modal__unread-badge">{unreadCount}</span>
              )}
            </div>
            <div className="notif-modal__actions">
              <button className="notif-modal__read-all-btn" onClick={handleReadAll}>
                모두읽음
              </button>
              {showSettingsButton && (
                <button
                  className="notif-modal__close-btn"
                  onClick={() => { onNavigateSettings?.(); onClose() }}
                  title="알림 설정"
                >
                  <Settings size={14} />
                </button>
              )}
              {onNavigateList && (
                <button
                  className="notif-modal__close-btn"
                  onClick={() => { onNavigateList(); onClose() }}
                  title="전체 알림 보기"
                >
                  <List size={14} />
                </button>
              )}
              <button className="notif-modal__close-btn" onClick={onClose}>
                <X size={14} />
              </button>
            </div>
          </div>

          {/* ── 카테고리 탭 (관리자 알림 피드는 전부 system뿐이라 탭 없이 통합 표시) ── */}
          {showCategories && (
            <div className="notif-modal__tabs">
              {CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  className={`notif-modal__tab ${activeTab === cat.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}

          {/* ── 알림 목록 ── */}
          <div className="notif-modal__list">
            {loading ? (
              // 로딩 중
              <div className="notif-modal__empty">
                <span className="notif-modal__spinner" />
                <span>불러오는 중...</span>
              </div>
            ) : filtered.length === 0 ? (
              // 알림 없을 때 empty state (조회 실패 시에는 별도 문구로 구분)
              <div className="notif-modal__empty">
                <BellOff size={32} color="#334155" />
                <span>{loadError ? '알림을 불러오지 못했습니다' : '알림이 없습니다'}</span>
              </div>
            ) : (
              filtered.map(notif => (
                <NotifCard
                  key={notif.id}
                  notif={notif}
                  onClick={() => handleCardClick(notif)}
                  onDelete={(e) => handleDelete(e, notif.id)}
                />
              ))
            )}
          </div>
        </div>,
        document.body
      )}
      {showDetail && (
        <NotificationDetailModal
          notif={selectedNotif}
          onClose={() => setSelectedNotif(null)}
          onNavigateCamera={(cameraId) => {
            onNavigateCamera?.(cameraId)
            onClose()
          }}
        />
      )}
    </>
  )
}

// ── 알림 카드 (전체 목록 페이지에서도 재사용) ──
// onDelete 미전달 시 삭제 버튼 자체를 숨긴다 (예: 관리자 알림 피드는 음수 id 합성 항목이라 삭제가 실제로 동작하지 않음)
export function NotifCard({ notif, onClick, onDelete }) {
  // 썸네일 이미지 로드 실패 여부
  const [imgError, setImgError] = useState(false)

  // 타입별 아이콘 (썸네일 fallback 용도)
  const Icon = TYPE_ICON[notif.type] ?? Bell

  return (
    <div
      className={[
        'notif-card',
        notif.isRead  ? 'notif-card--read' : '',
        notif._isNew  ? 'notif-card--new'  : '',  // SSE 실시간 수신 시 하이라이트
      ].join(' ')}
      onClick={onClick}
    >
      {/* 썸네일: 실패 시 타입 아이콘으로 fallback */}
      <div className="notif-card__thumb">
        {notif.thumbnail && !imgError ? (
          <img
            src={notif.thumbnail}
            alt="알림 썸네일"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="notif-card__thumb-icon">
            <Icon size={18} />
          </div>
        )}
        {/* 읽지 않은 알림 표시 점 */}
        {!notif.isRead && <span className="notif-card__dot" />}
      </div>

      {/* 알림 내용 */}
      <div className="notif-card__body">
        <div className="notif-card__title-row">
          <span className="notif-card__title">{notif.title}</span>
          {/* 30초 dedup 윈도우 내 동일 카메라·유형 재감지 시 SSE로 갱신되는 반복 발생 횟수 */}
          {notif.duplicateCount > 1 && (
            <span className="notif-card__dup-badge">{notif.duplicateCount}회</span>
          )}
        </div>
        <div className="notif-card__msg">{notif.message}</div>
        <div className="notif-card__time">{formatTime(notif.createdAt)}</div>
      </div>

      {/* 개별 삭제 버튼 - onDelete 없으면(관리자 알림 피드) 숨김 */}
      {onDelete && (
        <button
          className="notif-card__delete"
          onClick={onDelete}
          title="알림 삭제"
        >
          <X size={11} />
        </button>
      )}
    </div>
  )
}

// ── 시간 포맷 헬퍼 (전체 목록 페이지에서도 재사용) ──
// ISO 문자열 → "방금 전" / "N분 전" / "N시간 전" / "N일 전"
export function formatTime(isoStr) {
  if (!isoStr) return ''
  const diffSec = Math.floor((Date.now() - new Date(isoStr)) / 1000)
  if (diffSec < 60)    return '방금 전'
  if (diffSec < 3600)  return `${Math.floor(diffSec / 60)}분 전`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}시간 전`
  return `${Math.floor(diffSec / 86400)}일 전`
}
