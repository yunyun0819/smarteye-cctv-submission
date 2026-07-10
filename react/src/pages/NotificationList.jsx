import { useState, useEffect, useCallback, useMemo } from 'react'
import { ChevronLeft, ChevronRight, BellOff, Search } from 'lucide-react'
import { api } from '../api/Http'
import { NotifCard, CATEGORIES } from '../components/NotificationModal'
import NotificationDetailModal from '../components/NotificationDetailModal'

const PAGE_SIZE = 20

// 로컬 Date를 백엔드 LocalDateTime 파싱 형식("yyyy-MM-ddTHH:mm:ss", 타임존 오프셋 없음)으로 변환
// toISOString()은 UTC로 변환해버려 한국시간 기준 날짜 범위와 어긋나므로 로컬 필드로 직접 조합
function toLocalDateTimeParam(date) {
  const pad = n => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    + `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/**
 * NotificationList — 계정 메뉴의 "전체 알림 보기"에서 진입하는 전체 목록 페이지
 * 20건씩 페이지네이션하며, 목록/읽음/삭제 API는 NotificationModal과 동일하게 사용
 * 날짜 범위·검색은 서버에서 전체 이력 대상으로 필터링(현재 페이지 안에서만 걸러지지 않도록).
 * 카테고리 탭(알림 모달과 동일 분류)은 서버 필터링된 현재 페이지 안에서 프론트가 추가로 분류한다.
 */
export default function NotificationList({ onNavigateCamera }) {
  const [notifications, setNotifications] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selectedNotif, setSelectedNotif] = useState(null)
  const [activeTab, setActiveTab] = useState('all')
  const [searchInput, setSearchInput] = useState('') // 입력창에 즉시 반영되는 원본 값
  const [search, setSearch] = useState('') // 디바운스된 값 - 실제 API 호출에 사용
  const [dateRange, setDateRange] = useState('all') // 'all' | 'today' | '7d' | '30d' | 'custom'
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  // 검색어는 타이핑마다 API를 호출하지 않도록 400ms 디바운스
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 400)
    return () => clearTimeout(timer)
  }, [searchInput])

  // 현재 선택된 날짜 범위를 서버 필터 파라미터(dateFrom/dateTo)로 변환
  const dateParams = useMemo(() => {
    const now = new Date()
    if (dateRange === 'today') {
      const from = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      return { dateFrom: toLocalDateTimeParam(from), dateTo: toLocalDateTimeParam(new Date(from.getTime() + 24 * 60 * 60 * 1000)) }
    }
    if (dateRange === '7d') {
      return { dateFrom: toLocalDateTimeParam(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)) }
    }
    if (dateRange === '30d') {
      return { dateFrom: toLocalDateTimeParam(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)) }
    }
    if (dateRange === 'custom') {
      const params = {}
      if (customStart) params.dateFrom = toLocalDateTimeParam(new Date(`${customStart}T00:00:00`))
      if (customEnd) params.dateTo = toLocalDateTimeParam(new Date(new Date(`${customEnd}T00:00:00`).getTime() + 24 * 60 * 60 * 1000))
      return params
    }
    return {}
  }, [dateRange, customStart, customEnd])

  const fetchPage = useCallback(async (targetPage) => {
    setLoading(true)
    try {
      const offset = (targetPage - 1) * PAGE_SIZE
      const category = activeTab === 'all' ? undefined : activeTab
      const params = { limit: PAGE_SIZE, offset, search: search.trim() || undefined, category, ...dateParams }
      const [listRes, countRes] = await Promise.all([
        api.get('/api/notifications', { params }),
        api.get('/api/notifications/count/total', { params: { search: params.search, dateFrom: params.dateFrom, dateTo: params.dateTo, category } }),
      ])
      const fetched = (listRes.data?.data ?? []).map(n => ({ ...n, isRead: n.isRead ?? n.read }))
      setNotifications(fetched)
      setTotal(countRes.data?.data ?? 0)
    } catch (err) {
      console.error('알림 전체 목록 조회 실패:', err)
      setNotifications([])
    } finally {
      setLoading(false)
    }
  }, [search, dateParams, activeTab])

  useEffect(() => { fetchPage(page) }, [page, fetchPage])

  // 검색어·날짜 범위·카테고리 탭이 바뀌면 1페이지로 되돌린다 (렌더 중 상태 조정 - 이펙트 대신 React 권장 패턴 사용)
  const filterKey = `${search}|${dateParams.dateFrom ?? ''}|${dateParams.dateTo ?? ''}|${activeTab}`
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey)
    setPage(1)
  }

  const handleCardClick = async (notif) => {
    if (!notif.isRead) {
      setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isRead: true } : n))
      try { await api.patch(`/api/notifications/${notif.id}/read`) } catch (err) { console.error('읽음 처리 실패:', err) }
    }
    setSelectedNotif({ ...notif, isRead: true })
  }

  const handleDelete = async (e, id) => {
    e.stopPropagation()
    setNotifications(prev => prev.filter(n => n.id !== id))
    setTotal(t => Math.max(0, t - 1))
    try { await api.delete(`/api/notifications/${id}`) } catch (err) { console.error('알림 삭제 실패:', err) }
  }

  // 카테고리 탭·날짜 범위·검색 모두 서버에서 필터링된 상태로 notifications에 들어있음 (fetchPage 참고)

  // 일자별 그룹핑 (최신 날짜 그룹이 먼저 오도록 - notifications는 이미 최신순으로 조회됨)
  const groupedByDate = useMemo(() => {
    const groups = []
    const indexByKey = new Map()
    for (const notif of notifications) {
      const key = notif.createdAt ? new Date(notif.createdAt).toDateString() : '날짜 없음'
      if (!indexByKey.has(key)) {
        indexByKey.set(key, groups.length)
        groups.push({ key, label: formatDateLabel(notif.createdAt), items: [] })
      }
      groups[indexByKey.get(key)].items.push(notif)
    }
    return groups
  }, [notifications])

  return (
    <div className="content">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 10, marginBottom: 16, gap: 12 }}>
        <div style={{ fontSize: 13, color: '#64748b' }}>전체 {total}건</div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: 8, gap: 8, minWidth: 0 }}>
          {/* ── 날짜 범위 선택 ── */}
          <select
            value={dateRange}
            onChange={e => setDateRange(e.target.value)}
            style={{
              background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 8,
              padding: '6px 10px', fontSize: 12, color: '#e2e8f0', cursor: 'pointer', flexShrink: 0,
            }}
          >
            <option value="all">전체 기간</option>
            <option value="today">오늘</option>
            <option value="7d">최근 7일</option>
            <option value="30d">최근 30일</option>
            <option value="custom">직접 선택</option>
          </select>

          {dateRange === 'custom' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <input
                type="date"
                value={customStart}
                onChange={e => setCustomStart(e.target.value)}
                style={{
                  background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 8,
                  padding: '5px 8px', fontSize: 12, color: '#e2e8f0', width: 132,
                }}
              />
              <span style={{ color: '#64748b', fontSize: 12 }}>~</span>
              <input
                type="date"
                value={customEnd}
                onChange={e => setCustomEnd(e.target.value)}
                style={{
                  background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 8,
                  padding: '5px 8px', fontSize: 12, color: '#e2e8f0', width: 132,
                }}
              />
            </div>
          )}

          {/* ── 이름·일자 검색 ── */}
          <div className="search-box" style={{ width: 220, minWidth: 160, flexShrink: 1 }}>
            <Search size={13} color="#64748b" />
            <input
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder="알림 이름·내용 검색…"
            />
          </div>
        </div>
      </div>

      {/* ── 카테고리 탭 ── */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 12, borderBottom: '1px solid rgba(0,212,255,0.08)' }}>
        {CATEGORIES.map(cat => (
          <button
            key={cat.id}
            onClick={() => setActiveTab(cat.id)}
            style={{
              fontSize: 12, background: 'none', border: 'none',
              borderBottom: activeTab === cat.id ? '2px solid #00d4ff' : '2px solid transparent',
              color: activeTab === cat.id ? '#00d4ff' : '#64748b',
              padding: '7px 12px', cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* flexShrink:0 없으면 부모(.content)가 overflow-y:auto라 스크롤될 것 같지만,
          실제로는 이 박스가 column flex의 shrink 대상이 되어 남는 공간만큼 찌그러지고
          overflow:hidden 때문에 초과분이 스크롤 없이 그냥 잘려 보인다 - 항상 내용 높이 그대로 렌더링되게 고정 */}
      <div style={{
        background: '#11151c', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 10,
        overflow: 'hidden', minHeight: 200, flexShrink: 0,
      }}>
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 60, color: '#475569', fontSize: 12 }}>
            불러오는 중...
          </div>
        ) : notifications.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 60, color: '#475569', fontSize: 12 }}>
            <BellOff size={32} color="#334155" />
            <span>알림이 없습니다</span>
          </div>
        ) : (
          groupedByDate.map(group => (
            <div key={group.key}>
              <div style={{
                padding: '8px 14px', fontSize: 11.5, fontWeight: 600, color: '#64748b',
                background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.04)',
                position: 'sticky', top: 0,
              }}>
                {group.label}
              </div>
              {group.items.map(notif => (
                <NotifCard
                  key={notif.id}
                  notif={notif}
                  onClick={() => handleCardClick(notif)}
                  onDelete={(e) => handleDelete(e, notif.id)}
                />
              ))}
            </div>
          ))
        )}
      </div>

      {/* ── 페이지네이션 ── */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16 }}>
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            style={{
              display: 'flex', alignItems: 'center', background: 'none', border: '1px solid rgba(0,212,255,0.15)',
              borderRadius: 6, padding: 6, cursor: page === 1 ? 'not-allowed' : 'pointer', color: page === 1 ? '#334155' : '#94a3b8',
            }}
          >
            <ChevronLeft size={14} />
          </button>

          {getPageNumbers(page, totalPages).map((p, i) => (
            p === '...' ? (
              <span key={`dots-${i}`} style={{ minWidth: 20, textAlign: 'center', fontSize: 12, color: '#334155' }}>…</span>
            ) : (
              <button
                key={p}
                onClick={() => setPage(p)}
                style={{
                  minWidth: 30, height: 30, borderRadius: 6, fontSize: 12, cursor: 'pointer',
                  background: p === page ? 'rgba(0,212,255,0.12)' : 'none',
                  border: p === page ? '1px solid rgba(0,212,255,0.4)' : '1px solid transparent',
                  color: p === page ? '#00d4ff' : '#64748b',
                }}
              >
                {p}
              </button>
            )
          ))}

          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            style={{
              display: 'flex', alignItems: 'center', background: 'none', border: '1px solid rgba(0,212,255,0.15)',
              borderRadius: 6, padding: 6, cursor: page === totalPages ? 'not-allowed' : 'pointer', color: page === totalPages ? '#334155' : '#94a3b8',
            }}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      )}

      <NotificationDetailModal
        notif={selectedNotif}
        onClose={() => setSelectedNotif(null)}
        onNavigateCamera={(cameraId) => { onNavigateCamera?.(cameraId) }}
      />
    </div>
  )
}

// ── 페이지네이션 버튼 목록 생성 (현재 페이지 주변 delta개 + 처음/끝 페이지, 나머지는 '...' 생략) ──
// 예: getPageNumbers(25, 50) → [1, '...', 23, 24, 25, 26, 27, '...', 50]
function getPageNumbers(current, total, delta = 2) {
  const range = []
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || (i >= current - delta && i <= current + delta)) {
      range.push(i)
    }
  }

  const withDots = []
  let prev
  for (const i of range) {
    if (prev !== undefined) {
      if (i - prev === 2) withDots.push(prev + 1)
      else if (i - prev !== 1) withDots.push('...')
    }
    withDots.push(i)
    prev = i
  }
  return withDots
}

// ── 일자 그룹 헤더 라벨 ── "오늘" / "어제" / "2026년 7월 5일 일요일"
function formatDateLabel(isoStr) {
  if (!isoStr) return '날짜 없음'
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return '날짜 없음'

  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)

  if (d.toDateString() === today.toDateString()) return '오늘'
  if (d.toDateString() === yesterday.toDateString()) return '어제'
  return d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })
}
