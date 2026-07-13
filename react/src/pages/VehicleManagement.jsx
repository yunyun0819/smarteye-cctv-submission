import { useState, useEffect } from 'react'
import {
  Car, Search, AlertTriangle, LogIn, LogOut,
  ShieldAlert, Plus, Trash2, Camera, BadgeCheck,
  ChevronLeft, ChevronRight,
} from 'lucide-react'
import { vehicleApi } from '../api'

const PAGE_SIZE = 10

/** 화면 너비에 따라 한 번에 보여줄 페이지 번호 버튼 개수를 계산 */
function useMaxVisiblePages() {
  const [maxVisible, setMaxVisible] = useState(() => calc(typeof window !== 'undefined' ? window.innerWidth : 1024))

  function calc(width) {
    if (width < 480) return 3
    if (width < 768) return 5
    if (width < 1024) return 7
    return 10
  }

  useEffect(() => {
    const onResize = () => setMaxVisible(calc(window.innerWidth))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return maxVisible
}

/** 현재 페이지를 중심으로 화면에 들어갈 만큼만 페이지 번호를 잘라서 반환 */
function getVisiblePageRange(page, totalPages, maxVisible) {
  if (totalPages <= maxVisible) {
    return { start: 0, end: totalPages - 1 }
  }
  let start = Math.max(0, page - Math.floor(maxVisible / 2))
  let end = start + maxVisible - 1
  if (end > totalPages - 1) {
    end = totalPages - 1
    start = end - maxVisible + 1
  }
  return { start, end }
}

/** 목록 하단 페이지네이션 컨트롤 — 총건수/현재범위 표시 + 이전/페이지번호/다음 */
function Pagination({ page, setPage, totalPages, totalCount }) {
  const maxVisible = useMaxVisiblePages()
  if (totalCount === 0) return null
  const { start, end } = getVisiblePageRange(page, totalPages, maxVisible)
  const pageNumbers = Array.from({ length: end - start + 1 }, (_, i) => start + i)
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, flexWrap: 'wrap', gap: 6 }}>
      <span style={{ fontSize: 11, color: '#94a3b8' }}>
        {`${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, totalCount)} / ${totalCount}건`}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'nowrap', overflow: 'hidden' }}>
        <button className="ptz-btn" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
          <ChevronLeft size={13} />
        </button>
        {start > 0 && (
          <>
            <button className="grid-btn" onClick={() => setPage(0)} style={{ minWidth: 28 }}>1</button>
            {start > 1 && <span style={{ color: '#94a3b8', fontSize: 11 }}>…</span>}
          </>
        )}
        {pageNumbers.map(i => (
          <button key={i} className={`grid-btn ${page === i ? 'active' : ''}`}
            onClick={() => setPage(i)} style={{ minWidth: 28 }}>{i + 1}</button>
        ))}
        {end < totalPages - 1 && (
          <>
            {end < totalPages - 2 && <span style={{ color: '#94a3b8', fontSize: 11 }}>…</span>}
            <button className="grid-btn" onClick={() => setPage(totalPages - 1)} style={{ minWidth: 28 }}>{totalPages}</button>
          </>
        )}
        <button className="ptz-btn" disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>
          <ChevronRight size={13} />
        </button>
      </div>
    </div>
  )
}

export default function VehicleManagement() {
  const [vehicles, setVehicles] = useState([])
  const [blacklist, setBlacklist] = useState([])
  const [regular, setRegular] = useState([])
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState(null) // null: 검색 안 함(전체 목록 사용)
  const [tab, setTab] = useState('log')
  const [newPlate, setNewPlate] = useState('')
  const [newReason, setNewReason] = useState('')
  const [newRegPlate, setNewRegPlate] = useState('')
  const [newRegOwner, setNewRegOwner] = useState('')
  const [newRegMemo, setNewRegMemo] = useState('')

  // 페이지네이션 — 탭/목록별로 각각 관리(10건씩)
  const [logPage, setLogPage] = useState(0)
  const [regularPage, setRegularPage] = useState(0)
  const [blacklistPage, setBlacklistPage] = useState(0)

  useEffect(() => {
    vehicleApi.getAll().then(setVehicles)
    vehicleApi.getBlacklist().then(setBlacklist)
    vehicleApi.getRegular().then(setRegular)
  }, [])

  // 번호판 검색 — 서버 사이드 검색(vehicleApi.searchByPlate)에 디바운스 적용
  useEffect(() => {
    if (!search.trim()) {
      setSearchResults(null)
      return
    }
    const timer = setTimeout(() => {
      vehicleApi.searchByPlate(search.trim()).then(setSearchResults)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => { setLogPage(0) }, [search, searchResults])

  const filtered = searchResults !== null ? searchResults : vehicles
  const logTotalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const logPaged = filtered.slice(logPage * PAGE_SIZE, logPage * PAGE_SIZE + PAGE_SIZE)

  const regularTotalPages = Math.max(1, Math.ceil(regular.length / PAGE_SIZE))
  const regularPaged = regular.slice(regularPage * PAGE_SIZE, regularPage * PAGE_SIZE + PAGE_SIZE)

  const blacklistTotalPages = Math.max(1, Math.ceil(blacklist.length / PAGE_SIZE))
  const blacklistPaged = blacklist.slice(blacklistPage * PAGE_SIZE, blacklistPage * PAGE_SIZE + PAGE_SIZE)

  // 삭제 등으로 목록이 줄어 현재 페이지가 범위를 벗어나면 마지막 페이지로 보정
  useEffect(() => {
    setLogPage(p => Math.min(p, logTotalPages - 1))
  }, [logTotalPages])
  useEffect(() => {
    setRegularPage(p => Math.min(p, regularTotalPages - 1))
  }, [regularTotalPages])
  useEffect(() => {
    setBlacklistPage(p => Math.min(p, blacklistTotalPages - 1))
  }, [blacklistTotalPages])

  // KPI는 "금일" 기준이므로 status뿐 아니라 date(yyyy-MM-dd, 로컬 기준)도 오늘과 일치해야 함
  const now = new Date()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const todayVehicles = vehicles.filter(v => v.date === todayStr)
  const todayEntrance = todayVehicles.filter(v => v.status === 'entrance').length
  const todayExit     = todayVehicles.filter(v => v.status === 'exit').length
  const todayAlert    = todayVehicles.filter(v => v.status === 'alert').length

  const handleAddBlacklist = () => {
    if (!newPlate.trim()) return
    vehicleApi.addToBlacklist({ plate: newPlate.trim(), reason: newReason.trim() || '사유 없음', addedDate: new Date().toISOString().slice(0, 10), addedBy: '관리자' })
      .then(item => {
        setBlacklist(prev => [...prev, item])
        setNewPlate('')
        setNewReason('')
      })
  }

  const handleRemoveBlacklist = (id) => {
    vehicleApi.removeFromBlacklist(id).then(() => {
      setBlacklist(prev => prev.filter(b => b.id !== id))
    })
  }

  const handleAddRegular = () => {
    if (!newRegPlate.trim()) return
    vehicleApi.addToRegular({
      plate: newRegPlate.trim(),
      ownerName: newRegOwner.trim() || null,
      memo: newRegMemo.trim() || null,
      addedBy: '관리자',
    }).then(item => {
      setRegular(prev => [...prev, item])
      setNewRegPlate('')
      setNewRegOwner('')
      setNewRegMemo('')
    })
  }

  const handleRemoveRegular = (id) => {
    vehicleApi.removeFromRegular(id).then(() => {
      setRegular(prev => prev.filter(r => r.id !== id))
    })
  }

  return (
    <div className="content">
      {/* KPI */}
      <div className="kpi-row">
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)' }}>
            <LogIn size={18} color="#10b981" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#10b981' }}>{todayEntrance}건</div>
            <div className="kpi-label">금일 입차</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(0,212,255,0.1)', border: '1px solid rgba(0,212,255,0.25)' }}>
            <LogOut size={18} color="#00d4ff" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#00d4ff' }}>{todayExit}건</div>
            <div className="kpi-label">금일 출차</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)' }}>
            <AlertTriangle size={18} color="#ef4444" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#ef4444' }}>{todayAlert}건</div>
            <div className="kpi-label">금일 알림</div>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-icon" style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)' }}>
            <ShieldAlert size={18} color="#f59e0b" />
          </div>
          <div className="kpi-body">
            <div className="kpi-value" style={{ color: '#f59e0b' }}>{blacklist.length}건</div>
            <div className="kpi-label">블랙리스트 등록</div>
          </div>
        </div>
      </div>

      {/* 탭 */}
      <div style={{ display: 'flex', gap: 4 }}>
        {[['log','출입 기록'],['regular','정기차량 관리'],['blacklist','블랙리스트 관리']].map(([v, l]) => (
          <button key={v} className={`tab-btn ${tab === v ? 'active' : ''}`} onClick={() => setTab(v)}>{l}</button>
        ))}
      </div>

      {tab === 'log' && (
        <section className="cam-section" style={{ flex: 1 }}>
          <div className="section-header">
            <div className="section-title">
              <Car size={14} color="#f59e0b" />
              <span>차량 출입 기록</span>
              <span className="section-badge">{filtered.length}건</span>
            </div>
            <div className="search-box" style={{ width: 220 }}>
              <Search size={13} color="#94a3b8" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="번호판 검색…" />
            </div>
          </div>

          <table className="vehicle-table">
            <thead>
              <tr>
                <th>시간</th><th>카메라</th><th>차량 번호</th><th>상태</th><th>구분</th>
              </tr>
            </thead>
            <tbody>
              {logPaged.map((v, i) => (
                <tr key={i}>
                  <td className="mono">{v.time}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#e2e8f0' }}>
                      <Camera size={10} color="#94a3b8" />{v.camera}
                    </div>
                  </td>
                  <td className="plate">{v.plate}</td>
                  <td>
                    <span className={`status-badge ${v.status}`}>
                      {v.status === 'entrance' && <><LogIn size={9} /> 입차</>}
                      {v.status === 'exit'     && <><LogOut size={9} /> 출차</>}
                      {v.status === 'alert'    && <><AlertTriangle size={9} /> 알림</>}
                      {v.status === 'detected' && <><Car size={9} /> 인식</>}
                    </span>
                  </td>
                  <td>
                    {v.isBlacklist
                      ? <span style={{ fontSize: 10, color: '#ef4444', display: 'flex', alignItems: 'center', gap: 3 }}><ShieldAlert size={10} /> 블랙리스트</span>
                      : v.isRegular
                        ? <span style={{ fontSize: 10, color: '#10b981', display: 'flex', alignItems: 'center', gap: 3 }}><BadgeCheck size={10} /> 정기차량</span>
                        : <span style={{ fontSize: 10, color: '#64748b' }}>—</span>
                    }
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={logPage} setPage={setLogPage} totalPages={logTotalPages} totalCount={filtered.length} />
        </section>
      )}

      {tab === 'regular' && (
        <section className="cam-section" style={{ flex: 1 }}>
          <div className="section-header">
            <div className="section-title">
              <BadgeCheck size={14} color="#10b981" />
              <span>정기차량 관리</span>
              <span className="section-badge" style={{ background: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.25)', color: '#10b981' }}>{regular.length}건</span>
            </div>
          </div>

          {/* 추가 폼 */}
          <div className="blacklist-add-form">
            <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 8 }}>새 정기차량 등록</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <div className="search-box" style={{ width: 180 }}>
                <Car size={12} color="#64748b" />
                <input value={newRegPlate} onChange={e => setNewRegPlate(e.target.value)}
                  placeholder="번호판 (예: 서울 12 가 3456)" />
              </div>
              <div className="search-box" style={{ width: 140 }}>
                <input value={newRegOwner} onChange={e => setNewRegOwner(e.target.value)}
                  placeholder="차주/입주민 이름" />
              </div>
              <div className="search-box" style={{ flex: 1, minWidth: 180 }}>
                <input value={newRegMemo} onChange={e => setNewRegMemo(e.target.value)}
                  placeholder="메모 (예: 101동 302호)" />
              </div>
              <button className="add-btn" onClick={handleAddRegular}>
                <Plus size={13} /> 등록
              </button>
            </div>
          </div>

          <table className="vehicle-table">
            <thead>
              <tr>
                <th>차량 번호</th><th>차주/입주민</th><th>메모</th><th>등록일</th><th>등록자</th><th>관리</th>
              </tr>
            </thead>
            <tbody>
              {regularPaged.map((r) => (
                <tr key={r.id}>
                  <td className="plate" style={{ color: '#10b981' }}>{r.plate}</td>
                  <td style={{ color: '#e2e8f0', fontSize: 12 }}>{r.ownerName || '—'}</td>
                  <td style={{ color: '#94a3b8', fontSize: 12 }}>{r.memo || '—'}</td>
                  <td className="mono" style={{ fontSize: 11 }}>{r.addedDate}</td>
                  <td style={{ color: '#94a3b8', fontSize: 12 }}>{r.addedBy}</td>
                  <td>
                    <button className="del-btn" onClick={() => handleRemoveRegular(r.id)}>
                      <Trash2 size={12} /> 해제
                    </button>
                  </td>
                </tr>
              ))}
              {regular.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: '#334155', padding: 32 }}>등록된 정기차량이 없습니다.</td></tr>
              )}
            </tbody>
          </table>
          <Pagination page={regularPage} setPage={setRegularPage} totalPages={regularTotalPages} totalCount={regular.length} />
        </section>
      )}

      {tab === 'blacklist' && (
        <section className="cam-section" style={{ flex: 1 }}>
          <div className="section-header">
            <div className="section-title">
              <ShieldAlert size={14} color="#ef4444" />
              <span>블랙리스트 관리</span>
              <span className="section-badge" style={{ background: 'rgba(239,68,68,0.1)', borderColor: 'rgba(239,68,68,0.25)', color: '#ef4444' }}>{blacklist.length}건</span>
            </div>
          </div>

          {/* 추가 폼 */}
          <div className="blacklist-add-form">
            <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 8 }}>새 번호판 등록</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <div className="search-box" style={{ width: 180 }}>
                <Car size={12} color="#64748b" />
                <input value={newPlate} onChange={e => setNewPlate(e.target.value)}
                  placeholder="번호판 (예: 서울 12 가 3456)" />
              </div>
              <div className="search-box" style={{ flex: 1, minWidth: 200 }}>
                <input value={newReason} onChange={e => setNewReason(e.target.value)}
                  placeholder="등록 사유" />
              </div>
              <button className="add-btn" onClick={handleAddBlacklist}>
                <Plus size={13} /> 등록
              </button>
            </div>
          </div>

          <table className="vehicle-table">
            <thead>
              <tr>
                <th>차량 번호</th><th>등록 사유</th><th>등록일</th><th>등록자</th><th>감지 횟수</th><th>관리</th>
              </tr>
            </thead>
            <tbody>
              {blacklistPaged.map((b) => (
                <tr key={b.id}>
                  <td className="plate" style={{ color: '#ef4444' }}>{b.plate}</td>
                  <td style={{ color: '#94a3b8', fontSize: 12 }}>{b.reason}</td>
                  <td className="mono" style={{ fontSize: 11 }}>{b.addedDate}</td>
                  <td style={{ color: '#94a3b8', fontSize: 12 }}>{b.addedBy}</td>
                  <td>
                    <span style={{ fontFamily: 'Share Tech Mono', fontSize: 12, color: b.hits > 0 ? '#ef4444' : '#475569' }}>
                      {b.hits}회
                    </span>
                  </td>
                  <td>
                    <button className="del-btn" onClick={() => handleRemoveBlacklist(b.id)}>
                      <Trash2 size={12} /> 해제
                    </button>
                  </td>
                </tr>
              ))}
              {blacklist.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: '#334155', padding: 32 }}>등록된 블랙리스트가 없습니다.</td></tr>
              )}
            </tbody>
          </table>
          <Pagination page={blacklistPage} setPage={setBlacklistPage} totalPages={blacklistTotalPages} totalCount={blacklist.length} />
        </section>
      )}
    </div>
  )
}
