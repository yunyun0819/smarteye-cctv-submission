import NotificationAlertSettings from '../components/NotificationAlertSettings'

// 사이드바 "이벤트 로그" 아래 전용 메뉴 - Basic 등급도 접근 가능 (시스템 설정 전체는 Pro 이상 전용)
export default function NotificationSettingsPage({ user }) {
  return (
    <div className="content">
      <NotificationAlertSettings user={user} />
    </div>
  )
}
