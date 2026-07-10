import { useState, useEffect } from 'react'
import { Megaphone, Mail, Pin, ChevronDown, ChevronUp } from 'lucide-react'
import { noticeApi } from '../api'

function formatDate(isoStr) {
  if (!isoStr) return ''
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/**
 * NoticeBoard — 계정 메뉴의 "공지/메세지"에서 진입하는 페이지
 * 관리자가 작성한 공지(전체 공개)와 메세지(나에게 지정된 것)를 탭으로 구분해서 보여준다.
 * 작성/수정/삭제는 관리자 전용이라 이 페이지는 조회만 담당한다.
 */
export default function NoticeBoard() {
  const [tab, setTab] = useState('notice') // 'notice' | 'message'
  const [notices, setNotices] = useState([])
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState(null)

  useEffect(() => {
    setLoading(true)
    Promise.all([noticeApi.getNotices(), noticeApi.getMessages()])
      .then(([n, m]) => { setNotices(n); setMessages(m) })
      .catch(() => { setNotices([]); setMessages([]) })
      .finally(() => setLoading(false))
  }, [])

  const list = tab === 'notice' ? notices : messages
  const emptyLabel = tab === 'notice' ? '등록된 공지가 없습니다.' : '받은 메세지가 없습니다.'

  return (
    <div className="content">
      {/* ── 탭 ── */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 16, borderBottom: '1px solid rgba(0,212,255,0.08)' }}>
        {[
          { id: 'notice', label: '공지', Icon: Megaphone, count: notices.length },
          { id: 'message', label: '메세지', Icon: Mail, count: messages.length },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => { setTab(t.id); setExpandedId(null) }}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              fontSize: 13, background: 'none', border: 'none',
              borderBottom: tab === t.id ? '2px solid #00d4ff' : '2px solid transparent',
              color: tab === t.id ? '#00d4ff' : '#64748b',
              padding: '8px 14px', cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            <t.Icon size={13} /> {t.label}
            <span style={{
              fontSize: 10, fontWeight: 600, padding: '1px 7px', borderRadius: 20,
              background: tab === t.id ? 'rgba(0,212,255,0.14)' : 'rgba(255,255,255,0.05)',
              color: tab === t.id ? '#00d4ff' : '#64748b',
            }}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      <div style={{
        background: '#11151c', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 10,
        overflow: 'hidden', minHeight: 200,
      }}>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 60, color: '#475569', fontSize: 12 }}>
            불러오는 중...
          </div>
        ) : list.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 60, color: '#475569', fontSize: 12 }}>
            {tab === 'notice' ? <Megaphone size={32} color="#334155" /> : <Mail size={32} color="#334155" />}
            <span>{emptyLabel}</span>
          </div>
        ) : (
          list.map(n => {
            const expanded = expandedId === n.noId
            return (
              <div key={n.noId} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div
                  onClick={() => setExpandedId(expanded ? null : n.noId)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '12px 16px', cursor: 'pointer', gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
                    {n.top && (
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 3,
                        fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 20,
                        background: 'rgba(245,158,11,0.12)', color: '#f59e0b', flexShrink: 0,
                      }}>
                        <Pin size={9} /> 고정
                      </span>
                    )}
                    <span style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {n.title}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    <span style={{ fontSize: 11, color: '#475569' }}>{formatDate(n.publishedAt)}</span>
                    {expanded ? <ChevronUp size={14} color="#475569" /> : <ChevronDown size={14} color="#475569" />}
                  </div>
                </div>
                {expanded && (
                  <div style={{ padding: '0 16px 16px' }}>
                    <div style={{
                      background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 8,
                      padding: 12, fontSize: 12, color: '#cbd5e1', lineHeight: 1.7, whiteSpace: 'pre-wrap',
                    }}>
                      {n.content}
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
