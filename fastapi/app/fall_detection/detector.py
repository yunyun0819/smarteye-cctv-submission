"""
[taemin] YOLOv8n-Pose + BoT-SORT 기반 낙상 / 발작(경련) / 장시간 낙상 / 의식불명 의심 감지 모듈
- RTSP 스트림을 카메라별 백그라운드 스레드로 처리
- BoT-SORT 트래커로 사람별 track_id 부여 (인물 재식별)
- 낙상          : 어깨-엉덩이 벡터 각도 기반 단일 프레임 판단
- 발작          : 사지 키포인트 이동 표준편차(高) 기반 다중 프레임 판단
- 장시간 낙상   : 낙상 상태 N초 이상 지속 시 판단
- 의식불명 의심 : 낙상 중 사지 키포인트 이동 표준편차(低) 기반 판단
- 감지 시 Spring Boot 알림 콜백(callback_url)과 이벤트로그 적재 콜백(event_ingest_url)으로 각각 POST 전송
"""

import collections
import cv2
import numpy as np
import threading
import requests
import logging
import time
from ultralytics import YOLO

from app.core.config import settings

logger = logging.getLogger(__name__)

# ── COCO 키포인트 인덱스 ──────────────────────────────────────
_SHOULDER_L, _SHOULDER_R = 5, 6
_HIP_L, _HIP_R           = 11, 12
_LIMB_INDICES             = [7, 8, 9, 10, 13, 14, 15, 16]  # 팔꿈치/손목/무릎/발목

# ── 공통 파라미터 ─────────────────────────────────────────────
_MIN_KP_CONF   = 0.3   # 키포인트 최소 신뢰도
_PROCESS_EVERY = 6     # 매 N번째 프레임만 분석 (30fps 기준 약 5fps)
_FPS           = 30 // _PROCESS_EVERY  # 처리 FPS (~5)

# ── 낙상 감지 파라미터 ────────────────────────────────────────
_FALL_ANGLE        = 45   # 수직 기준 각도 임계값 (이상이면 낙상 의심)
_FALL_FRAMES       = 5    # 연속 N 프레임 낙상 판정 시 이벤트 발생
_FALL_COOLDOWN_SEC = 30   # 낙상 알림 쿨다운 (초)

# ── 발작 감지 파라미터 ────────────────────────────────────────
_SEIZURE_BUFFER_SIZE    = 30    # 분석할 프레임 수 (~6초 분량 @ 5fps)
_SEIZURE_STD_THRESHOLD  = 15.0  # 관절 이동 표준편차 임계값 (픽셀, 이상이면 고이동)
_SEIZURE_MIN_LIMBS      = 3     # 고이동 관절 최소 개수
_SEIZURE_COOLDOWN_SEC   = 60    # 발작 알림 쿨다운 (초)

# ── 장시간 낙상 파라미터 ─────────────────────────────────────
_PROLONGED_FALL_SEC          = 60    # 낙상 후 N초 이상 지속 시 장시간 낙상
_PROLONGED_FALL_COOLDOWN_SEC = 120   # 장시간 낙상 알림 쿨다운 (초)

# ── 의식불명 의심 파라미터 ───────────────────────────────────
_UNCONSCIOUS_STD_THRESHOLD   = 3.0   # 관절 이동 표준편차 임계값 (픽셀, 미만이면 무동작)
_UNCONSCIOUS_MIN_STILL_LIMBS = 5     # 무동작 관절 최소 개수 (8개 중)
_UNCONSCIOUS_MIN_FALLEN_SEC  = 10    # 낙상 후 최소 N초 경과 후부터 판단
_UNCONSCIOUS_COOLDOWN_SEC    = 90    # 의식불명 알림 쿨다운 (초)

# ── 트래커 파라미터 ──────────────────────────────────────────
_TRACK_LOST_FRAMES = _FPS * 5   # N 프레임 미감지 시 상태 제거 (~5초)


class PersonState:
    """track_id별 개인 감지 상태"""

    def __init__(self):
        # 낙상
        self.fall_count             = 0
        self.fall_cooldown          = 0
        # 발작 / 의식불명 (공용 버퍼)
        self.kp_history             = collections.deque(maxlen=_SEIZURE_BUFFER_SIZE)
        self.seizure_cooldown       = 0
        # 낙상 지속
        self.is_fallen              = False
        self.fall_sustained_frames  = 0
        self.prolonged_fall_cooldown = 0
        # 의식불명
        self.unconscious_cooldown   = 0
        # 트래커 관리
        self.last_seen_frame        = 0


class FallDetector:
    """카메라별 낙상/발작/장시간낙상/의식불명 감지 싱글턴 관리자 (ReID 트래킹 포함)"""

    _model: YOLO | None = None
    _model_lock = threading.Lock()

    def __init__(self):
        # {camera_id: {"thread": Thread, "stop_event": Event}}
        self._cameras: dict[int, dict] = {}

    # ── YOLOv8n-Pose 모델 싱글턴 ─────────────────────────────
    @classmethod
    def get_model(cls) -> YOLO:
        if cls._model is None:
            with cls._model_lock:
                if cls._model is None:
                    model_path = settings.MODELS_DIR / "yolov8n-pose.pt"
                    logger.info(f"YOLOv8n-Pose 모델 로드 중... ({model_path})")
                    cls._model = YOLO(str(model_path))
                    logger.info("YOLOv8n-Pose 모델 로드 완료")
        return cls._model

    # ── 낙상 판단 ─────────────────────────────────────────────
    @staticmethod
    def _body_angle(kps_xy: np.ndarray, kps_conf: np.ndarray) -> float | None:
        """
        어깨 중점 → 엉덩이 중점 벡터의 수직 기준 각도 반환 (0~90°)
        - 0° : 완전 수직 (정상 직립)
        - 90°: 완전 수평 (누운 상태 / 낙상)
        키포인트 신뢰도 부족 시 None 반환
        """
        required = [_SHOULDER_L, _SHOULDER_R, _HIP_L, _HIP_R]
        if any(kps_conf[i] < _MIN_KP_CONF for i in required):
            return None

        sx = (kps_xy[_SHOULDER_L][0] + kps_xy[_SHOULDER_R][0]) / 2
        sy = (kps_xy[_SHOULDER_L][1] + kps_xy[_SHOULDER_R][1]) / 2
        hx = (kps_xy[_HIP_L][0]      + kps_xy[_HIP_R][0])      / 2
        hy = (kps_xy[_HIP_L][1]      + kps_xy[_HIP_R][1])      / 2

        dx, dy = hx - sx, hy - sy
        return abs(np.degrees(np.arctan2(abs(dx), abs(dy) + 1e-6)))

    # ── 발작 판단 ─────────────────────────────────────────────
    @staticmethod
    def _detect_seizure(kp_history: list) -> tuple[bool, float]:
        """
        키포인트 이력으로 발작 여부 판단
        팔꿈치/손목/무릎/발목의 이동 표준편차가 임계값 이상인 관절 수가
        _SEIZURE_MIN_LIMBS 이상이면 발작으로 판단
        """
        limb_positions: dict[int, list] = {i: [] for i in _LIMB_INDICES}

        for xy, conf in kp_history:
            for idx in _LIMB_INDICES:
                if conf[idx] >= _MIN_KP_CONF:
                    limb_positions[idx].append(xy[idx])

        high_movement = 0
        for idx, positions in limb_positions.items():
            if len(positions) < _SEIZURE_BUFFER_SIZE // 2:
                continue
            arr = np.array(positions)
            std = np.sqrt(np.std(arr[:, 0]) ** 2 + np.std(arr[:, 1]) ** 2)
            if std >= _SEIZURE_STD_THRESHOLD:
                high_movement += 1

        if high_movement >= _SEIZURE_MIN_LIMBS:
            # 발동 조건(최소 관절 수)을 충족한 시점의 신뢰도가 0.5~1.0이 되도록 스케일.
            # 기존 high_movement/8 산식은 최소 조건(3관절)에서 0.375가 나와
            # Spring Boot 쪽 신뢰도 필터(< 0.5 폐기)에 걸려 알림·이벤트로그가 모두 유실됐음
            span = len(_LIMB_INDICES) - _SEIZURE_MIN_LIMBS
            confidence = round(min(1.0, 0.5 + 0.5 * (high_movement - _SEIZURE_MIN_LIMBS) / span), 4)
            return True, confidence

        return False, 0.0

    # ── 의식불명 의심 판단 ────────────────────────────────────
    @staticmethod
    def _detect_unconscious(kp_history: list) -> tuple[bool, float]:
        """
        키포인트 이력으로 의식불명 여부 판단 (발작과 반대 조건)
        팔꿈치/손목/무릎/발목의 이동 표준편차가 임계값 미만인 관절 수가
        _UNCONSCIOUS_MIN_STILL_LIMBS 이상이면 무동작(의식불명 의심)으로 판단
        """
        limb_positions: dict[int, list] = {i: [] for i in _LIMB_INDICES}

        for xy, conf in kp_history:
            for idx in _LIMB_INDICES:
                if conf[idx] >= _MIN_KP_CONF:
                    limb_positions[idx].append(xy[idx])

        still_limbs = 0
        valid_limbs = 0
        for idx, positions in limb_positions.items():
            if len(positions) < _SEIZURE_BUFFER_SIZE // 2:
                continue
            valid_limbs += 1
            arr = np.array(positions)
            std = np.sqrt(np.std(arr[:, 0]) ** 2 + np.std(arr[:, 1]) ** 2)
            if std < _UNCONSCIOUS_STD_THRESHOLD:
                still_limbs += 1

        if valid_limbs == 0:
            return False, 0.0

        if still_limbs >= _UNCONSCIOUS_MIN_STILL_LIMBS:
            confidence = round(min(1.0, still_limbs / len(_LIMB_INDICES)), 4)
            return True, confidence

        return False, 0.0

    # ── 모니터링 스레드 본체 ──────────────────────────────────
    def _run(self, camera_id: int, rtsp_url: str, callback_url: str, event_ingest_url: str | None,
              stop_event: threading.Event):
        model = self.get_model()
        logger.info(f"[cam{camera_id}] RTSP 연결 시도: {rtsp_url}")

        cap = cv2.VideoCapture(rtsp_url)
        if not cap.isOpened():
            logger.error(f"[cam{camera_id}] RTSP 연결 실패")
            return

        logger.info(f"[cam{camera_id}] 낙상/발작/장시간낙상/의식불명 감지 시작 (ReID 트래킹 활성)")

        # track_id별 개인 상태
        person_states: dict[int, PersonState] = {}
        frame_idx = 0

        while not stop_event.is_set():
            ret, frame = cap.read()
            if not ret:
                logger.warning(f"[cam{camera_id}] 프레임 읽기 실패, 2초 후 재연결")
                cap.release()
                time.sleep(2)
                cap = cv2.VideoCapture(rtsp_url)
                continue

            frame_idx += 1
            if frame_idx % _PROCESS_EVERY != 0:
                continue

            # ── BoT-SORT 트래킹 + Pose 추론 ──────────────────
            results = model.track(frame, persist=True, tracker="botsort.yaml", verbose=False)

            active_ids: set[int] = set()

            for result in results:
                if result.boxes is None or result.keypoints is None:
                    continue

                track_ids_tensor = result.boxes.id
                if track_ids_tensor is None:
                    continue

                track_ids = track_ids_tensor.int().cpu().numpy()

                for i, track_id in enumerate(track_ids):
                    tid = int(track_id)
                    active_ids.add(tid)

                    if tid not in person_states:
                        person_states[tid] = PersonState()
                        logger.info(f"[cam{camera_id}] 새 인물 추적 시작 - trackId={tid}")

                    state = person_states[tid]
                    state.last_seen_frame = frame_idx

                    # 쿨다운 감소
                    state.fall_cooldown             = max(0, state.fall_cooldown - 1)
                    state.seizure_cooldown          = max(0, state.seizure_cooldown - 1)
                    state.prolonged_fall_cooldown   = max(0, state.prolonged_fall_cooldown - 1)
                    state.unconscious_cooldown      = max(0, state.unconscious_cooldown - 1)

                    kp   = result.keypoints[i]
                    xy   = kp.xy[0].cpu().numpy()    # (17, 2)
                    conf = kp.conf[0].cpu().numpy()   # (17,)

                    # 키포인트 버퍼 적재
                    state.kp_history.append((xy, conf))

                    # ── 낙상 판단 ─────────────────────────────
                    angle = self._body_angle(xy, conf)
                    if angle is not None and angle >= _FALL_ANGLE:
                        state.fall_count += 1
                    else:
                        state.fall_count = max(0, state.fall_count - 1)

                    state.is_fallen = state.fall_count > 0

                    if state.fall_count >= _FALL_FRAMES and state.fall_cooldown == 0:
                        confidence = round(min(1.0, state.fall_count / (_FALL_FRAMES * 2)), 4)
                        logger.info(f"[cam{camera_id}] 낙상 감지! trackId={tid}, confidence={confidence}")
                        self._notify(callback_url, event_ingest_url, camera_id, confidence, "FALL_DETECTED", tid)
                        state.fall_cooldown = _FALL_COOLDOWN_SEC * _FPS
                        state.fall_count = 0

                    # ── 낙상 지속 시간 추적 ───────────────────
                    if state.is_fallen:
                        state.fall_sustained_frames += 1
                    else:
                        state.fall_sustained_frames = 0

                    # ── 장시간 낙상 ───────────────────────────
                    if (state.is_fallen
                            and state.fall_sustained_frames >= _PROLONGED_FALL_SEC * _FPS
                            and state.prolonged_fall_cooldown == 0):
                        logger.info(f"[cam{camera_id}] 장시간 낙상 감지! trackId={tid}")
                        self._notify(callback_url, event_ingest_url, camera_id, 1.0, "PROLONGED_FALL", tid)
                        state.prolonged_fall_cooldown = _PROLONGED_FALL_COOLDOWN_SEC * _FPS
                        state.fall_sustained_frames = 0

                    # ── 발작 ──────────────────────────────────
                    if (state.is_fallen
                            and len(state.kp_history) >= _SEIZURE_BUFFER_SIZE
                            and state.seizure_cooldown == 0):
                        is_seizure, sz_conf = self._detect_seizure(list(state.kp_history))
                        if is_seizure:
                            logger.info(f"[cam{camera_id}] 발작 감지! trackId={tid}, confidence={sz_conf}")
                            self._notify(callback_url, event_ingest_url, camera_id, sz_conf, "SEIZURE_DETECTED", tid)
                            state.seizure_cooldown = _SEIZURE_COOLDOWN_SEC * _FPS

                    # ── 의식불명 의심 ─────────────────────────
                    if (state.is_fallen
                            and state.fall_sustained_frames >= _UNCONSCIOUS_MIN_FALLEN_SEC * _FPS
                            and len(state.kp_history) >= _SEIZURE_BUFFER_SIZE
                            and state.unconscious_cooldown == 0
                            and state.seizure_cooldown == 0):
                        is_unconscious, unc_conf = self._detect_unconscious(list(state.kp_history))
                        if is_unconscious:
                            logger.info(f"[cam{camera_id}] 의식불명 의심! trackId={tid}, confidence={unc_conf}")
                            self._notify(callback_url, event_ingest_url, camera_id, unc_conf, "UNCONSCIOUS_SUSPECTED", tid)
                            state.unconscious_cooldown = _UNCONSCIOUS_COOLDOWN_SEC * _FPS

            # ── 오래된 트래킹 상태 정리 ──────────────────────
            lost_ids = [
                tid for tid, s in person_states.items()
                if frame_idx - s.last_seen_frame > _TRACK_LOST_FRAMES
            ]
            for tid in lost_ids:
                logger.info(f"[cam{camera_id}] 인물 추적 종료 - trackId={tid}")
                del person_states[tid]

        cap.release()
        logger.info(f"[cam{camera_id}] 감지 종료")

    # ── Spring Boot 콜백 (알림 + 이벤트로그) ─────────────────
    def _notify(self, callback_url: str, event_ingest_url: str | None,
                camera_id: int, confidence: float, event_type: str, track_id: int):
        alert_payload = {
            "cameraId":   camera_id,
            "confidence": confidence,
            "eventType":  event_type,
            "trackId":    track_id,
        }
        self._post(callback_url, alert_payload, f"{event_type} 알림 콜백")

        if event_ingest_url:
            ingest_payload = {
                "cameraId":   camera_id,
                "confidence": confidence,
                "eventType":  event_type,
            }
            self._post(event_ingest_url, ingest_payload, f"{event_type} 이벤트로그 콜백")

    @staticmethod
    def _post(url: str, payload: dict, label: str):
        try:
            requests.post(url, json=payload, timeout=5)
            logger.info(f"[{label}] 전송 완료 → {url}")
        except Exception as e:
            logger.error(f"[{label}] 전송 실패: {e}")

    # ── 공개 API ─────────────────────────────────────────────
    def start(self, camera_id: int, rtsp_url: str, callback_url: str, event_ingest_url: str | None = None) -> bool:
        """감지 시작. 이미 실행 중이면 False 반환."""
        if camera_id in self._cameras:
            return False
        stop_event = threading.Event()
        t = threading.Thread(
            target=self._run,
            args=(camera_id, rtsp_url, callback_url, event_ingest_url, stop_event),
            daemon=True,
            name=f"fall-cam-{camera_id}"
        )
        self._cameras[camera_id] = {"thread": t, "stop_event": stop_event}
        t.start()
        return True

    def stop(self, camera_id: int) -> bool:
        """감지 중지. 존재하지 않으면 False 반환."""
        entry = self._cameras.pop(camera_id, None)
        if entry is None:
            return False
        entry["stop_event"].set()
        entry["thread"].join(timeout=5)
        return True

    def status(self) -> dict:
        """현재 감지 중인 카메라 목록 반환."""
        return {
            "active_cameras": list(self._cameras.keys()),
            "count": len(self._cameras)
        }


# 수동 시작(NotificationController.startFallDetect)과 reconciler 자동 기동(fall_runner)이
# 같은 카메라를 중복 관리하지 않도록 프로세스 전역에서 공유하는 싱글턴
fall_detector = FallDetector()
