import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, User, Mail, Phone, ImagePlus, Lock, Check, AlertCircle, Loader, UserX } from 'lucide-react'
import { myPageApi } from '../api'
import { resolveImageUrl } from '../utils/profileImage'

const inputStyle = {
  width: '100%', boxSizing: 'border-box',
  background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 8,
  padding: '8px 12px', fontSize: 12, color: '#e2e8f0', outline: 'none',
  fontFamily: 'inherit',
}

const fieldLabelStyle = { fontSize: 11, color: '#64748b', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 5 }

const MAX_IMAGE_SIZE = 5 * 1024 * 1024 // 5MB, 백엔드 제한과 동일

function InlineMessage({ status }) {
  if (!status) return null
  const ok = status.success
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 6, fontSize: 11,
      color: ok ? '#10b981' : '#ef4444', marginTop: 2,
    }}>
      {ok ? <Check size={12} /> : <AlertCircle size={12} />}
      {status.message}
    </div>
  )
}

export default function AccountEditModal({ onClose, onSaved, onWithdrawn }) {
  const [loading, setLoading] = useState(true)
  const [nickname, setNickname] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [profileImageUrl, setProfileImageUrl] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileStatus, setProfileStatus] = useState(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadError, setUploadError] = useState('')

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [passwordStatus, setPasswordStatus] = useState(null)

  const [withdrawing, setWithdrawing] = useState(false)
  const [withdrawStatus, setWithdrawStatus] = useState(null)
  const [withdrawPassword, setWithdrawPassword] = useState('')

  useEffect(() => {
    myPageApi.getProfile().then(profile => {
      setNickname(profile?.nickname ?? '')
      setEmail(profile?.email ?? '')
      setPhone(profile?.phone ?? '')
      setProfileImageUrl(profile?.profileImageUrl ?? '')
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // 같은 파일 다시 선택해도 change 이벤트가 발생하도록 초기화
    if (!file) return

    setUploadError('')
    if (file.size > MAX_IMAGE_SIZE) {
      setUploadError('이미지 용량은 5MB 이하여야 합니다.')
      return
    }

    setUploadingImage(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await myPageApi.uploadProfileImage(formData)
      if (res.success) {
        setProfileImageUrl(res.data)
      } else {
        setUploadError(res.message)
      }
    } catch {
      setUploadError('업로드에 실패했습니다. 잠시 후 다시 시도해주세요.')
    } finally {
      setUploadingImage(false)
    }
  }

  const handleSaveProfile = async () => {
    setProfileStatus(null)
    if (!nickname.trim() || !email.trim()) {
      setProfileStatus({ success: false, message: '이름과 이메일을 입력해주세요.' })
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setProfileStatus({ success: false, message: '올바른 이메일 형식이 아닙니다.' })
      return
    }
    // 0으로 시작 + 지역/이동통신 식별번호(1~2자리) + 국번(3~4자리) + 번호(4자리), 하이픈은 선택 - 백엔드(MyPageController)와 동일 규칙
    if (phone.trim() && !/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(phone.trim())) {
      setProfileStatus({ success: false, message: '올바른 휴대폰 번호 형식이 아닙니다. (예: 010-1234-5678)' })
      return
    }
    setProfileSaving(true)
    try {
      const res = await myPageApi.updateProfile({
        nickname: nickname.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        profileImageUrl: profileImageUrl.trim() || null,
      })
      setProfileStatus({ success: res.success, message: res.message })
      if (res.success) onSaved?.({ nickname: nickname.trim(), email: email.trim(), phone: phone.trim() || null, profileImageUrl: profileImageUrl.trim() || null })
    } catch {
      setProfileStatus({ success: false, message: '저장에 실패했습니다. 잠시 후 다시 시도해주세요.' })
    } finally {
      setProfileSaving(false)
    }
  }

  const handleSavePassword = async () => {
    setPasswordStatus(null)
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordStatus({ success: false, message: '모든 비밀번호 항목을 입력해주세요.' })
      return
    }
    if (newPassword.length < 8) {
      setPasswordStatus({ success: false, message: '새 비밀번호는 8자 이상이어야 합니다.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ success: false, message: '새 비밀번호가 일치하지 않습니다.' })
      return
    }
    setPasswordSaving(true)
    try {
      const res = await myPageApi.updatePassword({ currentPassword, newPassword })
      setPasswordStatus({ success: res.success, message: res.message })
      if (res.success) {
        setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
      }
    } catch {
      setPasswordStatus({ success: false, message: '변경에 실패했습니다. 잠시 후 다시 시도해주세요.' })
    } finally {
      setPasswordSaving(false)
    }
  }

  // 회원 탈퇴 — 실제 삭제가 아닌 서버에서 u_status='WITHDRAWN' 처리, 성공 시 로그아웃 처리로 이어짐
  // 세션 탈취/자리 비움 상태에서의 실수·악의적 탈퇴를 막기 위해 현재 비밀번호 재확인을 요구한다 (백엔드에서도 재검증)
  const handleWithdraw = async () => {
    setWithdrawStatus(null)
    if (!withdrawPassword) {
      setWithdrawStatus({ success: false, message: '비밀번호를 입력해주세요.' })
      return
    }
    if (!window.confirm('정말 탈퇴하시겠습니까?\n탈퇴 후에는 다시 로그인할 수 없습니다.')) return

    setWithdrawing(true)
    try {
      const res = await myPageApi.withdrawAccount(withdrawPassword)
      if (res.success) {
        onWithdrawn?.()
      } else {
        setWithdrawStatus({ success: false, message: res.message || '탈퇴 처리에 실패했습니다.' })
      }
    } catch {
      setWithdrawStatus({ success: false, message: '탈퇴 처리에 실패했습니다. 잠시 후 다시 시도해주세요.' })
    } finally {
      setWithdrawing(false)
    }
  }

  return createPortal(
    <>
      {/* 배경 오버레이 */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)', zIndex: 10000 }}
      />

      {/* 모달 — 화면 정중앙 */}
      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 460, maxHeight: 'calc(100vh - 60px)', overflowY: 'auto',
        background: '#0f1923',
        border: '1px solid #1e2d3d', borderRadius: 16,
        zIndex: 10001, padding: 28,
        display: 'flex', flexDirection: 'column', gap: 20,
      }}>
        {/* 헤더 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <User size={16} color="#00d4ff" />
            <span style={{ fontSize: 15, fontWeight: 600, color: '#e2e8f0' }}>계정 수정</span>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569', padding: 4, lineHeight: 0 }}
          >
            <X size={16} />
          </button>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '24px 0', fontSize: 12, color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Loader size={13} className="spin" /> 계정 정보 불러오는 중...
          </div>
        ) : (
          <>
            {/* ── 기본 정보 ── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8' }}>기본 정보</div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 56, height: 56, borderRadius: '50%', flexShrink: 0,
                  background: profileImageUrl ? `url(${resolveImageUrl(profileImageUrl)}) center/cover` : 'rgba(0,212,255,0.1)',
                  border: '1px solid #1e2d3d',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {!profileImageUrl && <User size={22} color="#00d4ff" />}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={fieldLabelStyle}><ImagePlus size={10} /> 프로필 사진</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <label style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      cursor: uploadingImage ? 'not-allowed' : 'pointer',
                      background: '#0a1628', border: '1px solid #1e2d3d', borderRadius: 8,
                      padding: '6px 12px', fontSize: 11, color: '#94a3b8',
                    }}>
                      {uploadingImage ? <Loader size={12} className="spin" /> : <ImagePlus size={12} />}
                      {uploadingImage ? '업로드 중...' : '사진 선택'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handleFileChange}
                        disabled={uploadingImage}
                        style={{ display: 'none' }}
                      />
                    </label>
                    {profileImageUrl && (
                      <button
                        onClick={() => setProfileImageUrl('')}
                        style={{ background: 'none', border: 'none', color: '#475569', fontSize: 11, cursor: 'pointer', textDecoration: 'underline' }}
                      >
                        제거
                      </button>
                    )}
                  </div>
                  {uploadError && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#ef4444', marginTop: 5 }}>
                      <AlertCircle size={11} /> {uploadError}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div style={fieldLabelStyle}><User size={10} /> 이름</div>
                <input value={nickname} onChange={e => setNickname(e.target.value)} placeholder="닉네임" maxLength={30} style={inputStyle} />
              </div>

              <div>
                <div style={fieldLabelStyle}><Mail size={10} /> 이메일</div>
                <input value={email} onChange={e => setEmail(e.target.value)} placeholder="user@example.com" style={inputStyle} spellCheck={false} />
              </div>

              <div>
                <div style={fieldLabelStyle}><Phone size={10} /> 휴대폰 번호</div>
                <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="010-1234-5678" style={inputStyle} spellCheck={false} />
                <div style={{ fontSize: 10, color: '#334155', marginTop: 4 }}>문자(SMS) 알림을 받으려면 등록이 필요합니다.</div>
              </div>

              <InlineMessage status={profileStatus} />

              <button
                onClick={handleSaveProfile}
                disabled={profileSaving}
                style={{
                  alignSelf: 'flex-end',
                  display: 'flex', alignItems: 'center', gap: 6,
                  background: 'rgba(0,212,255,0.12)', border: '1px solid rgba(0,212,255,0.4)',
                  borderRadius: 8, padding: '7px 16px', cursor: profileSaving ? 'not-allowed' : 'pointer',
                  fontSize: 12, color: '#00d4ff', opacity: profileSaving ? 0.6 : 1,
                }}
              >
                {profileSaving ? <><Loader size={12} className="spin" /> 저장 중...</> : '기본 정보 저장'}
              </button>
            </div>

            <div style={{ height: 1, background: '#1e2d3d' }} />

            {/* ── 비밀번호 변경 ── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8' }}>비밀번호 변경</div>

              <div>
                <div style={fieldLabelStyle}><Lock size={10} /> 현재 비밀번호</div>
                <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} style={inputStyle} />
              </div>
              <div>
                <div style={fieldLabelStyle}><Lock size={10} /> 새 비밀번호 (8자 이상)</div>
                <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} style={inputStyle} />
              </div>
              <div>
                <div style={fieldLabelStyle}><Lock size={10} /> 새 비밀번호 확인</div>
                <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} style={inputStyle} />
              </div>

              <InlineMessage status={passwordStatus} />

              <button
                onClick={handleSavePassword}
                disabled={passwordSaving}
                style={{
                  alignSelf: 'flex-end',
                  display: 'flex', alignItems: 'center', gap: 6,
                  background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.4)',
                  borderRadius: 8, padding: '7px 16px', cursor: passwordSaving ? 'not-allowed' : 'pointer',
                  fontSize: 12, color: '#10b981', opacity: passwordSaving ? 0.6 : 1,
                }}
              >
                {passwordSaving ? <><Loader size={12} className="spin" /> 변경 중...</> : '비밀번호 변경'}
              </button>
            </div>

            <div style={{ height: 1, background: '#1e2d3d' }} />

            {/* ── 회원 탈퇴 (위험 구역) ── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#ef4444' }}>회원 탈퇴</div>
              <div style={{ fontSize: 11, color: '#64748b', lineHeight: 1.5 }}>
                탈퇴 시 계정이 비활성화되며 더 이상 로그인할 수 없습니다.
              </div>

              <div>
                <div style={fieldLabelStyle}><Lock size={10} /> 비밀번호 확인</div>
                <input
                  type="password"
                  value={withdrawPassword}
                  onChange={e => setWithdrawPassword(e.target.value)}
                  placeholder="현재 비밀번호를 입력하세요"
                  style={inputStyle}
                />
              </div>

              <InlineMessage status={withdrawStatus} />

              <button
                onClick={handleWithdraw}
                disabled={withdrawing || !withdrawPassword}
                style={{
                  alignSelf: 'flex-end',
                  display: 'flex', alignItems: 'center', gap: 6,
                  background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)',
                  borderRadius: 8, padding: '7px 16px', cursor: (withdrawing || !withdrawPassword) ? 'not-allowed' : 'pointer',
                  fontSize: 12, color: '#ef4444', opacity: (withdrawing || !withdrawPassword) ? 0.6 : 1,
                }}
              >
                {withdrawing ? <><Loader size={12} className="spin" /> 처리 중...</> : <><UserX size={12} /> 회원 탈퇴</>}
              </button>
            </div>
          </>
        )}
      </div>
    </>,
    document.body
  )
}
