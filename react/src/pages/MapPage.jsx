import { useState, useEffect } from 'react'
import { mapApi, cameraApi, notificationApi } from '../api'
import { api } from '../api/Http'
import MapMainView from './map/MapMainView'
import CameraPlacementView from './map/CameraPlacementView'
import MapRegistrationView from './map/MapRegistrationView'
import NotificationDetailModal from '../components/NotificationDetailModal'

export default function MapPage({ showEventOverlay = false, onNavigateCamera }) {
  const [view, setView] = useState('main') // 'main' | 'placement' | 'registration'
  const [floors, setFloors] = useState([])
  const [placements, setPlacements] = useState({}) // { [floorId]: [...] }
  const [selectedFloorId, setSelectedFloorId] = useState(null)
  const [cameras, setCameras] = useState([])
  const [eventsByCamera, setEventsByCamera] = useState(new Map()) // Map<cameraId, notif[]>
  const [selectedEvent, setSelectedEvent] = useState(null)

  // 초기 데이터 로드
  useEffect(() => {
    mapApi.getFloors().then(data => {
      setFloors(data)
      if (data.length > 0) setSelectedFloorId(prev => prev ?? data[0].id)
    })
    cameraApi.getAll().then(setCameras)
  }, [])

  // 지도에 이벤트 위치 표시 토글이 켜져 있으면, 최근 알림(이벤트)을 카메라별로 묶어서 주기적으로 조회
  useEffect(() => {
    if (!showEventOverlay) {
      setEventsByCamera(new Map())
      return
    }
    let cancelled = false
    const loadRecentEvents = () => {
      // 안읽음-우선 정렬인 일반 목록 API 대신 순수 최신순 전용 API 사용
      // (오래된 미확인 알림이 30건을 채우면 방금 발생한 이벤트가 지도에 안 뜨는 문제 방지)
      notificationApi.getRecentWithCamera(30)
        .then(list => {
          if (cancelled) return
          const grouped = new Map()
          for (const notif of list) {
            if (notif.cameraId == null) continue
            const list2 = grouped.get(notif.cameraId) ?? []
            list2.push(notif)
            grouped.set(notif.cameraId, list2)
          }
          setEventsByCamera(grouped)
        })
        .catch(() => {})
    }
    loadRecentEvents()
    const timer = setInterval(loadRecentEvents, 15000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [showEventOverlay])

  // 층 변경 시 해당 층 배치 정보 로드
  useEffect(() => {
    if (!selectedFloorId) return
    if (placements[selectedFloorId] !== undefined) return // 이미 로드됨
    mapApi.getPlacements(selectedFloorId).then(items =>
      setPlacements(prev => ({ ...prev, [selectedFloorId]: items }))
    )
  }, [selectedFloorId])

  // ── 층 CRUD ──
  const handleCreateFloor = async (data) => {
    const saved = await mapApi.saveFloor(data)
    setFloors(prev => [...prev, saved])
    setSelectedFloorId(saved.id)
    return saved
  }

  const handleUpdateFloor = async (id, data) => {
    const updated = await mapApi.updateFloor(id, data)
    setFloors(prev => prev.map(f => f.id === id ? { ...f, ...updated } : f))
  }

  const handleDeleteFloor = async (id) => {
    await mapApi.deleteFloor(id)
    setFloors(prev => {
      const next = prev.filter(f => f.id !== id)
      if (selectedFloorId === id) setSelectedFloorId(next[0]?.id ?? null)
      return next
    })
    setPlacements(prev => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }

  // ── 배치 저장 ──
  const handleSavePlacements = async (floorId, items) => {
    await mapApi.savePlacements(floorId, items)
    setPlacements(prev => ({ ...prev, [floorId]: items }))
    setView('main')
  }

  // 이벤트 마커 클릭 시 상세 모달 오픈 (읽음 처리는 알림 목록과 동일하게 처리)
  const handleOpenEventDetail = async (notif) => {
    setSelectedEvent({ ...notif, isRead: true })
    if (!notif.isRead) {
      try { await api.patch(`/api/notifications/${notif.id}/read`) } catch (err) { console.error('읽음 처리 실패:', err) }
    }
  }

  // 공통 props
  const sharedProps = { floors, selectedFloorId, setSelectedFloorId, placements, cameras }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
      {view === 'placement' ? (
        <CameraPlacementView
          {...sharedProps}
          onSave={handleSavePlacements}
          onCancel={() => setView('main')}
        />
      ) : view === 'registration' ? (
        <MapRegistrationView
          floors={floors}
          onCreateFloor={handleCreateFloor}
          onUpdateFloor={handleUpdateFloor}
          onDeleteFloor={handleDeleteFloor}
          onDone={() => setView('main')}
        />
      ) : (
        <MapMainView
          {...sharedProps}
          showEventOverlay={showEventOverlay}
          eventsByCamera={eventsByCamera}
          onOpenEventDetail={handleOpenEventDetail}
          onGoPlacement={() => setView('placement')}
          onGoRegistration={() => setView('registration')}
        />
      )}
      <NotificationDetailModal
        notif={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onNavigateCamera={(cameraId) => onNavigateCamera?.(cameraId)}
      />
    </div>
  )
}
