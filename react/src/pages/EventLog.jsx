/**
 * [김도희] 이벤트 로그 페이지
 *
 * 담당 기능:
 * - 필터 API (etc_event_type / el_severity / el_camera_id)
 * - 페이지네이션 API
 * - KPI 통계 (정상·주의·경고·위험 4단계)
 * - CSV 보내기
 * - 행 클릭 → EventLogDetailModal
 */
import { useState, useEffect, useCallback } from 'react'
import { FileText, Users, Car, AlertTriangle, Shield, Filter, Download, Camera, ChevronLeft, ChevronRight, History } from 'lucide-react'
import { eventApi } from '../api/eventApi'
import EventLogDetailModal from '../components/EventLogDetailModal'

/** 유형 배지 — event_type_code (person/vehicle/alert/shield) */
const TYPE_CONFIG = {
  person:  { label: '사람',   color: '#00d4ff', Icon: Users         },
  vehicle: { label: '차량',   color: '#10b981', Icon: Car           },
  alert:   { label: '알림',   color: '#ef4444', Icon: AlertTriangle },
  shield:  { label: '보안',   color: '#f59e0b', Icon: Shield        },
}
/** 심각도 배지 — el_severity 4단계 (백엔드 riskScore 구간 분류 결과) */
const SEVERITY_CONFIG = {
  normal:  { label: '정상', color: '#10b981', bg: 'rgba(16,185,129,0.1)',  border: 'rgba(16,185,129,0.25)' },
  caution: { label: '주의', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.25)' },
  warning: { label: '경고', color: '#f97316', bg: 'rgba(249,115,22,0.1)', border: 'rgba(249,115,22,0.25)' },
  danger:  { label: '위험', color: '#ef4444', bg: 'rgba(239,68,68,0.1)',  border: 'rgba(239,68,68,0.25)' },
  info:    { label: '정상', color: '#10b981', bg: 'rgba(16,185,129,0.1)',  border: 'rgba(16,185,129,0.25)' }, // 구버전 info 호환
}

/** AI 재분류 응답 한글 라벨 → severity 코드 */
const severityFromLabel = (label) => {
  switch (label) {
    case '위험': return 'danger'
    case '경고': return 'warning'
    case '주의': return 'caution'
  }
  return 'normal'
}

const PAGE_SIZE = 8

/** 페이지가 많을 때 1 … 4 5 6 … N 형태로 축약 (0-based) */
function getPageNumbers(current, total, delta = 2) {
  if (total <= 0) return []
  if (total === 1) return [0]

  const range = []
  for (let i = 0; i < total; i++) {
    if (i === 0 || i === total - 1 || (i >= current - delta && i <= current + delta)) {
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

export default function EventLog() {
  // ── 목록 / 필터 / 페이지네이션 ──
  const [events, setEvents] = useState([])
  const [stats, setStats] = useState({ normalCount: 0, cautionCount: 0, warningCount: 0, dangerCount: 0, totalCount: 0 })
  const [typeFilter, setTypeFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [cameraFilter, setCameraFilter] = useState('all')
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [cameraOptions, setCameraOptions] = useState([])

  // ── 상세 모달 / AI 재분류 ──
  const [selectedId, setSelectedId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [reclassifyLoading, setReclassifyLoading] = useState(false)
  const [completeLoading, setCompleteLoading] = useState(false)
  const [exportHistory, setExportHistory] = useState([])
  const [showExportHistory, setShowExportHistory] = useState(false)

  /** API 필터 객체 — getList / getStats / exportCsv 공통 */
  const filter = {
    type: typeFilter,
    severity: severityFilter,
    cameraId: cameraFilter,
  }

  const loadEvents = useCallback(() => {
    /** GET /api/events — 필터 + 페이지네이션 */
    eventApi.getList(filter, page, PAGE_SIZE).then((data) => {
      const list = data?.events ?? []
      setEvents(list)
      setTotalCount(data?.totalCount ?? list.length)
      setTotalPages(data?.totalPages ?? 0)

      setCameraOptions(prev => {
        const map = new Map(prev.map(c => [String(c.cameraId), c]))
        list.forEach(e => {
          if (e.cameraId) map.set(String(e.cameraId), { cameraId: e.cameraId, camera: e.camera })
        })
        return Array.from(map.values())
      })
    })
  }, [typeFilter, severityFilter, cameraFilter, page])

  /** GET /api/events/stats — KPI 카드 갱신 */
  const loadStats = useCallback(() => {
    eventApi.getStats(filter).then(setStats)
  }, [typeFilter, severityFilter, cameraFilter])

  useEffect(() => { loadEvents() }, [loadEvents])
  useEffect(() => { loadStats() }, [loadStats])

  const loadExportHistory = useCallback(() => {
    eventApi.getExportHistory().then((rows) => setExportHistory(Array.isArray(rows) ? rows : []))
  }, [])

  useEffect(() => {
    if (showExportHistory) loadExportHistory()
  }, [showExportHistory, loadExportHistory])

  useEffect(() => {
    setPage(0)
  }, [typeFilter, severityFilter, cameraFilter])

  const openDetail = (eventId) => {
    setSelectedId(eventId)
    setDetailLoading(true)
    setDetail(null)
    eventApi.getDetail(eventId)
      .then(setDetail)
      .finally(() => setDetailLoading(false))
  }

  const closeDetail = () => {
    setSelectedId(null)
    setDetail(null)
  }

  const handleComplete = () => {
    if (!selectedId || completeLoading) return
    setCompleteLoading(true)
    eventApi.updateStatus(selectedId, '처리완료')
      .then(() => eventApi.getDetail(selectedId))
      .then((updated) => {
        if (updated) setDetail(updated)
        loadEvents()
      })
      .catch(() => {
        alert('처리 상태 변경에 실패했습니다.')
      })
      .finally(() => setCompleteLoading(false))
  }

  /** POST /api/events/:id/classify — 상세 모달 AI 재분류 */
  const handleReclassify = (model) => {
    if (!selectedId) return
    setReclassifyLoading(true)
    eventApi.classifyEvent(selectedId, model)
      .then((result) => {
        setDetail(prev => prev ? {
          ...prev,
          aiModelName: result.modelName,
          predictedType: result.predictedType,
          predictedSeverity: result.predictedSeverity,
          confidenceScore: result.confidenceScore != null
            ? Math.round(result.confidenceScore * 10000) / 100
            : prev.confidenceScore,
          riskScore: result.riskScore,
          aiReason: result.aiReason,
          severity: severityFromLabel(result.predictedSeverity),
          severityLabel: result.predictedSeverity,
        } : prev)
        loadEvents()
        loadStats()
      })
      .finally(() => setReclassifyLoading(false))
  }

  /** GET /api/events/export — CSV 다운로드 */
  const handleExport = () => {
    eventApi.exportCsv(filter).then((blob) => {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `event_log_${Date.now()}.csv`
      a.click()
      URL.revokeObjectURL(url)
      if (showExportHistory) loadExportHistory()
    })
  }

  const formatExportTime = (value) => {
    if (!value) return '-'
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return String(value)
    const pad = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  return (
    <div className="content">
      {/* 필터 바 — type / severity / cameraId */}
      <div className="log-filter-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Filter size={13} color="#94a3b8" />
          <span style={{ fontSize: 11, color: '#94a3b8' }}>필터</span>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <span style={{ fontSize: 10, color: '#94a3b8', alignSelf: 'center' }}>유형</span>
          {[['all','전체'],['person','사람'],['vehicle','차량'],['alert','알림']].map(([v, l]) => (
            <button key={v} className={`log-filter-chip ${typeFilter === v ? 'active' : ''}`}
              onClick={() => setTypeFilter(v)}>{l}</button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <span style={{ fontSize: 10, color: '#94a3b8', alignSelf: 'center' }}>심각도</span>
          {[['all','전체'],['normal','정상'],['caution','주의'],['warning','경고'],['danger','위험']].map(([v, l]) => (
            <button key={v} className={`log-filter-chip ${severityFilter === v ? 'active' : ''}`}
              onClick={() => setSeverityFilter(v)}>{l}</button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <span style={{ fontSize: 10, color: '#94a3b8', alignSelf: 'center' }}>카메라</span>
          <select className="log-select" value={cameraFilter} onChange={e => setCameraFilter(e.target.value)}>
            <option value="all">전체</option>
            {cameraOptions.map(c => (
              <option key={c.cameraId} value={c.cameraId}>{c.camera}</option>
            ))}
          </select>
        </div>

        <button className="log-export-btn" onClick={handleExport}>
          <Download size={12} />보내기
        </button>
        <button
          className={`log-filter-chip ${showExportHistory ? 'active' : ''}`}
          onClick={() => setShowExportHistory(v => !v)}
          type="button"
        >
          <History size={12} style={{ marginRight: 4, verticalAlign: -2 }} />
          보내기 이력
        </button>
      </div>

      {showExportHistory && (
        <div className="cam-section" style={{ marginBottom: 12, padding: '10px 14px' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#cbd5e1', marginBottom: 8 }}>CSV보내기 이력</div>
          {exportHistory.length === 0 ? (
            <div style={{ fontSize: 12, color: '#64748b' }}>보내기 이력이 없습니다.</div>
          ) : (
            <table className="vehicle-table" style={{ fontSize: 11 }}>
              <thead>
                <tr>
                  <th>파일명</th>
                  <th style={{ width: 60 }}>건수</th>
                  <th style={{ width: 130 }}>보낸 시각</th>
                  <th>필터 조건</th>
                </tr>
              </thead>
              <tbody>
                {exportHistory.map((row) => (
                  <tr key={row.exportId}>
                    <td className="mono">{row.fileName}</td>
                    <td>{row.exportedCount}건</td>
                    <td className="mono">{formatExportTime(row.exportedAt)}</td>
                    <td style={{ color: '#94a3b8', fontSize: 10 }}>{row.filterCondition}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* KPI — 심각도 4단계 + 필터 결과 총건수 */}
      <div style={{ display: 'flex', gap: 12 }}>
        {/* KPI 4단계 — stats.normalCount 등 백엔드 EventLogStatsVO와 동일 필드 */}
        {['normal', 'caution', 'warning', 'danger'].map((key) => {
          const cfg = SEVERITY_CONFIG[key]
          const cnt = stats[`${key}Count`] ?? 0
          return (
            <div key={key} className="kpi-card" style={{ flex: 1, padding: '10px 14px' }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: cfg.bg, border: `1px solid ${cfg.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <AlertTriangle size={14} color={cfg.color} />
              </div>
              <div className="kpi-body">
                <div style={{ fontSize: 18, fontWeight: 700, color: cfg.color, fontFamily: 'Rajdhani' }}>{cnt}건</div>
                <div className="kpi-label">{cfg.label}</div>
              </div>
            </div>
          )
        })}
        <div className="kpi-card" style={{ flex: 1, padding: '10px 14px' }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FileText size={14} color="#8b5cf6" />
          </div>
          <div className="kpi-body">
            <div style={{ fontSize: 18, fontWeight: 700, color: '#8b5cf6', fontFamily: 'Rajdhani' }}>{stats.totalCount ?? totalCount}건</div>
            <div className="kpi-label">필터 결과</div>
          </div>
        </div>
      </div>

      {/* 이벤트 테이블 + 페이지네이션 */}
      <section className="cam-section" style={{ flex: 1 }}>
        <div className="section-header">
          <div className="section-title">
            <FileText size={14} color="#8b5cf6" />
            <span>이벤트 로그</span>
            <span className="section-badge">{totalCount}건</span>
          </div>
        </div>

        <table className="vehicle-table" style={{ fontSize: 12 }}>
          <thead>
            <tr>
              <th style={{ width: 70 }}>시간</th>
              <th style={{ width: 70 }}>유형</th>
              <th>이벤트 내용</th>
              <th style={{ width: 130 }}>카메라</th>
              <th style={{ width: 70 }}>심각도</th>
            </tr>
          </thead>
          <tbody>
            {events.map((ev) => {
              const tc = TYPE_CONFIG[ev.type] || TYPE_CONFIG.alert
              const sc = SEVERITY_CONFIG[ev.severity] || SEVERITY_CONFIG.normal
              const isProcessed = ev.status === '처리완료'
              return (
                <tr key={ev.id} className="log-row"
                  style={{
                    cursor: 'pointer',
                    background: selectedId === ev.id ? 'rgba(0,212,255,0.04)' : '',
                    opacity: isProcessed ? 0.5 : 1,
                  }}
                  onClick={() => openDetail(ev.id)}>
                  <td className="mono" style={{ fontSize: 11 }}>{ev.time}</td>
                  <td>
                    <span className="det-badge" style={{ background: `${tc.color}15`, border: `1px solid ${tc.color}30`, color: tc.color }}>
                      <tc.Icon size={9} /> {tc.label}
                    </span>
                  </td>
                  <td style={{ color: '#e2e8f0' }}>{ev.label}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#cbd5e1', fontSize: 11 }}>
                      <Camera size={10} color="#94a3b8" />{ev.camera}
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: 10, padding: '2px 7px', borderRadius: 5, background: sc.bg, border: `1px solid ${sc.border}`, color: sc.color }}>
                      {sc.label}
                    </span>
                  </td>
                </tr>
              )
            })}
            {events.length === 0 && (
              <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b', padding: 32 }}>조건에 맞는 이벤트가 없습니다.</td></tr>
            )}
          </tbody>
        </table>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, color: '#94a3b8', flexShrink: 0 }}>
            {totalCount > 0 ? `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, totalCount)} / ${totalCount}건` : ''}
          </span>
          {totalPages > 0 && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: '100%' }}>
              <button className="ptz-btn" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
                <ChevronLeft size={13} />
              </button>
              {getPageNumbers(page, totalPages).map((p, i) => (
                p === '...' ? (
                  <span key={`dots-${i}`} style={{ minWidth: 20, textAlign: 'center', fontSize: 12, color: '#64748b', lineHeight: '28px' }}>…</span>
                ) : (
                  <button key={p} className={`grid-btn ${page === p ? 'active' : ''}`}
                    onClick={() => setPage(p)} style={{ minWidth: 28 }}>{p + 1}</button>
                )
              ))}
              <button className="ptz-btn" disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>
                <ChevronRight size={13} />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* EventLogDetailModal — GET /api/events/:id 상세 */}
      {(selectedId || detailLoading) && (
        <EventLogDetailModal
          detail={detail}
          loading={detailLoading}
          onClose={closeDetail}
          onComplete={handleComplete}
          onReclassify={handleReclassify}
          reclassifyLoading={reclassifyLoading}
          completeLoading={completeLoading}
        />
      )}
    </div>
  )
}
