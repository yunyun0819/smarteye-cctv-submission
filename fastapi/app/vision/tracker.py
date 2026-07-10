"""간이 IOU 트래커 (그리디 매칭, 헝가리안 아님). 차량/사람 공용.

VehicleTracker/VehicleTrack.java 포팅. outside_zone_since/notified 필드는 호출자가
의미를 반전해서 재사용한다 — 불법주차는 "구역 밖" 체류, 무단침입은 "구역 안" 체류를 잰다.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from app.vision.yolo_common import Box, iou

IOU_MATCH_THRESH = 0.3
MAX_MISSED_FRAMES = 5


@dataclass
class Track:
    id: int
    box: Box
    center: tuple[float, float]
    prev_center: tuple[float, float] | None = None
    missed_frames: int = 0
    line_crossed: bool = False
    outside_zone_since: float | None = None
    notified: bool = False

    def update_box(self, box: Box) -> None:
        self.prev_center = self.center
        self.box = box
        self.center = box.center
        self.missed_frames = 0


class IouTracker:
    def __init__(self) -> None:
        self._tracks: list[Track] = []
        self._next_id = 1

    @property
    def tracks(self) -> list[Track]:
        return self._tracks

    def update(self, detections: list[Box]) -> list[Track]:
        matched = [False] * len(detections)
        for track in self._tracks:
            best_idx, best_iou = -1, IOU_MATCH_THRESH
            for i, det in enumerate(detections):
                if matched[i]:
                    continue
                v = iou(track.box, det)
                if v > best_iou:
                    best_iou, best_idx = v, i
            if best_idx >= 0:
                track.update_box(detections[best_idx])
                matched[best_idx] = True
            else:
                track.missed_frames += 1

        for i, det in enumerate(detections):
            if not matched[i]:
                self._tracks.append(Track(id=self._next_id, box=det, center=det.center))
                self._next_id += 1

        self._tracks = [t for t in self._tracks if t.missed_frames <= MAX_MISSED_FRAMES]
        return self._tracks
