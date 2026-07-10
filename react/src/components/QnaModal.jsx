import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, MessageCircle, Send, Loader, CheckCircle2, XCircle, Clock, ChevronDown, ChevronUp } from 'lucide-react'
import { qnaApi } from '../api'

const CATEGORIES = ['카메라/네트워크', '결제/요금제', '계정/보안', '기타']

const inputStyle = {
  width: '100%', boxSizing: 'border-box',
  background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 8,
  padding: '8px 12px', fontSize: 12, color: '#e2e8f0', outline: 'none',
  fontFamily: 'inherit',
}

const fieldLabelStyle = { fontSize: 11, color: '#64748b', marginBottom: 5 }

// qa_result → 상태 배지 (관리자 Q&A 관리 화면과 동일한 라벨/색상 체계)
function StatusBadge({ result }) {
  const cfg = result === 'ANSWERED'
    ? { label: '답변완료', color: '#10b981', Icon: CheckCircle2 }
    : result === 'REJECTED'
      ? { label: '반려', color: '#ef4444', Icon: XCircle }
      : { label: '답변대기', color: '#f59e0b', Icon: Clock }
  const { label, color, Icon } = cfg
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
      background: `${color}1a`, color,
    }}>
      <Icon size={10} /> {label}
    </span>
  )
}

function formatDate(isoStr) {
  if (!isoStr) return ''
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export default function QnaModal({ onClose }) {
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0])
  const [inquiry, setInquiry] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState(null)

  const [myInquiries, setMyInquiries] = useState([])
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState(null)

  // 최초 로딩 상태는 useState(true) 초기값으로 처리 — 재조회(문의 등록 후) 시에는 깜빡임 없이 목록만 갱신
  const loadMine = () => {
    qnaApi.getMine().then(setMyInquiries).catch(() => setMyInquiries([])).finally(() => setLoading(false))
  }

  useEffect(() => { loadMine() }, [])

  const handleSubmit = async () => {
    setSubmitStatus(null)
    if (!title.trim() || !inquiry.trim()) {
      setSubmitStatus({ success: false, message: '제목과 문의 내용을 입력해주세요.' })
      return
    }
    setSubmitting(true)
    try {
      const res = await qnaApi.create({ title: title.trim(), category, inquiry: inquiry.trim() })
      if (res.success) {
        setTitle(''); setInquiry('')
        setSubmitStatus({ success: true, message: '문의가 등록되었습니다.' })
        loadMine()
      } else {
        setSubmitStatus({ success: false, message: res.message || '문의 등록에 실패했습니다.' })
      }
    } catch {
      setSubmitStatus({ success: false, message: '문의 등록에 실패했습니다. 잠시 후 다시 시도해주세요.' })
    } finally {
      setSubmitting(false)
    }
  }

  return createPortal(
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)', zIndex: 10010 }} />

      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 480, maxHeight: 'calc(100vh - 60px)', overflowY: 'auto',
        background: '#0f1923',
        border: '1px solid #1e2d3d', borderRadius: 16,
        zIndex: 10011, padding: 28,
        display: 'flex', flexDirection: 'column', gap: 20,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageCircle size={16} color="#00d4ff" />
            <span style={{ fontSize: 15, fontWeight: 600, color: '#e2e8f0' }}>1:1 문의하기</span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569', padding: 4, lineHeight: 0 }}>
            <X size={16} />
          </button>
        </div>

        {/* ── 새 문의 작성 ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8' }}>새 문의 작성</div>

          <div>
            <div style={fieldLabelStyle}>카테고리</div>
            <select value={category} onChange={e => setCategory(e.target.value)} style={inputStyle}>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <div style={fieldLabelStyle}>제목</div>
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="문의 제목을 입력하세요" maxLength={100} style={inputStyle} />
          </div>

          <div>
            <div style={{ ...fieldLabelStyle, display: 'flex', justifyContent: 'space-between' }}>
              <span>문의 내용</span>
              <span style={{ color: inquiry.length > 2000 ? '#ef4444' : '#334155' }}>{inquiry.length} / 2000</span>
            </div>
            <textarea
              value={inquiry}
              onChange={e => setInquiry(e.target.value)}
              placeholder="문의하실 내용을 입력하세요"
              maxLength={2000}
              style={{ ...inputStyle, minHeight: 90, resize: 'vertical', lineHeight: 1.6 }}
            />
          </div>

          {submitStatus && (
            <div style={{ fontSize: 11, color: submitStatus.success ? '#10b981' : '#ef4444' }}>
              {submitStatus.message}
            </div>
          )}

          <button
            onClick={handleSubmit}
            disabled={submitting}
            style={{
              alignSelf: 'flex-end',
              display: 'flex', alignItems: 'center', gap: 6,
              background: 'rgba(0,212,255,0.12)', border: '1px solid rgba(0,212,255,0.4)',
              borderRadius: 8, padding: '7px 16px', cursor: submitting ? 'not-allowed' : 'pointer',
              fontSize: 12, color: '#00d4ff', opacity: submitting ? 0.6 : 1,
            }}
          >
            {submitting ? <><Loader size={12} className="spin" /> 등록 중...</> : <><Send size={12} /> 문의 등록</>}
          </button>
        </div>

        <div style={{ height: 1, background: '#1e2d3d' }} />

        {/* ── 내 문의 내역 ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8' }}>내 문의 내역</div>

          {loading ? (
            <div style={{ fontSize: 12, color: '#334155', textAlign: 'center', padding: '16px 0' }}>불러오는 중...</div>
          ) : myInquiries.length === 0 ? (
            <div style={{ fontSize: 12, color: '#334155', textAlign: 'center', padding: '16px 0' }}>등록된 문의가 없습니다.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {myInquiries.map(q => {
                const expanded = expandedId === q.qaId
                return (
                  <div key={q.qaId} style={{ border: '1px solid #1e2d3d', borderRadius: 8, overflow: 'hidden' }}>
                    <div
                      onClick={() => setExpandedId(expanded ? null : q.qaId)}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '10px 12px', cursor: 'pointer', gap: 8,
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {q.title}
                        </div>
                        <div style={{ fontSize: 10, color: '#475569', marginTop: 2 }}>
                          {q.category} · {formatDate(q.questionRegisteredAt)}
                        </div>
                      </div>
                      <StatusBadge result={q.result} />
                      {expanded ? <ChevronUp size={14} color="#475569" /> : <ChevronDown size={14} color="#475569" />}
                    </div>
                    {expanded && (
                      <div style={{ padding: '0 12px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 8, padding: 10, fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.6 }}>
                          {q.inquiry}
                        </div>
                        {q.answer && (
                          <div>
                            <div style={{ fontSize: 10, color: '#475569', marginBottom: 4 }}>
                              답변 {q.answerRegisteredAt && `· ${formatDate(q.answerRegisteredAt)}`}
                            </div>
                            <div style={{ background: 'rgba(0,212,255,0.06)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 8, padding: 10, fontSize: 11.5, color: '#e2e8f0', lineHeight: 1.6 }}>
                              {q.answer}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </>,
    document.body
  )
}
