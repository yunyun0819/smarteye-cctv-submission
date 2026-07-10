from app.vision.tracker import MAX_MISSED_FRAMES, IouTracker
from app.vision.yolo_common import Box


def box(x1, y1, x2, y2, conf=0.9):
    return Box(x1, y1, x2, y2, conf)


def test_same_position_keeps_same_track_id():
    tracker = IouTracker()
    tracks1 = tracker.update([box(0, 0, 10, 10)])
    track_id = tracks1[0].id
    tracks2 = tracker.update([box(1, 1, 11, 11)])  # 거의 같은 위치, IOU 높음
    assert len(tracks2) == 1
    assert tracks2[0].id == track_id
    assert tracks2[0].missed_frames == 0


def test_disappearing_track_is_removed_after_max_missed_frames():
    tracker = IouTracker()
    tracker.update([box(0, 0, 10, 10)])
    for _ in range(MAX_MISSED_FRAMES):
        tracks = tracker.update([])  # 검출 없음 -> missed_frames 누적
        assert len(tracks) == 1
    tracks = tracker.update([])  # MAX_MISSED_FRAMES 초과 -> 삭제
    assert len(tracks) == 0


def test_far_away_detection_creates_new_track():
    tracker = IouTracker()
    tracker.update([box(0, 0, 10, 10)])
    tracks = tracker.update([box(0, 0, 10, 10), box(100, 100, 110, 110)])
    assert len(tracks) == 2
    ids = {t.id for t in tracks}
    assert len(ids) == 2


def test_update_box_tracks_prev_center():
    tracker = IouTracker()
    tracker.update([box(0, 0, 10, 10)])  # center (5,5)
    # box(2,0,12,10)와 IOU=0.667(>0.3) -> 같은 트랙으로 매칭되어야 함
    tracks = tracker.update([box(2, 0, 12, 10)])
    assert len(tracks) == 1
    assert tracks[0].prev_center == (5.0, 5.0)
    assert tracks[0].center == (7.0, 5.0)
