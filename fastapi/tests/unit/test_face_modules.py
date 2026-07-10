"""안면 인식/마스크/오버레이 신규 모듈의 순수 로직 검증 (ONNX/DB 불필요)."""

from __future__ import annotations

import base64
import io

import numpy as np
from PIL import Image

from app.services import detection_cache
from app.services.face_enrollment import _decode_image
from app.vision.annotate import DrawBox, annotate_to_data_url
from app.vision.face.detector import INPUT_SIZE, STRIDES, decode_yunet
from app.vision.face.embedding import best_match, cosine_similarity
from app.vision.yolo_common import Box


# ── YuNet 디코드 ──────────────────────────────────────────────

def _empty_outputs():
    outputs = {}
    for s in STRIDES:
        n = (INPUT_SIZE // s) ** 2
        outputs[f"cls_{s}"] = np.zeros((1, n, 1), dtype=np.float32)
        outputs[f"obj_{s}"] = np.zeros((1, n, 1), dtype=np.float32)
        outputs[f"bbox_{s}"] = np.zeros((1, n, 4), dtype=np.float32)
        outputs[f"kps_{s}"] = np.zeros((1, n, 10), dtype=np.float32)
    return outputs


def test_decode_yunet_empty_returns_no_boxes():
    assert decode_yunet(_empty_outputs()) == []


def test_decode_yunet_single_cell_position_and_score():
    outputs = _empty_outputs()
    s = 8
    cols = INPUT_SIZE // s
    row, col = 10, 20
    idx = row * cols + col
    outputs[f"cls_{s}"][0, idx, 0] = 0.81
    outputs[f"obj_{s}"][0, idx, 0] = 1.0
    # bbox: (dx=0.5, dy=0.5, log_w=log(4), log_h=log(2)) -> 중심 (col+0.5)*8, 크기 4*8 x 2*8
    outputs[f"bbox_{s}"][0, idx] = [0.5, 0.5, np.log(4.0), np.log(2.0)]

    boxes = decode_yunet(outputs, score_thresh=0.6)
    assert len(boxes) == 1
    b = boxes[0]
    assert abs(b.confidence - 0.9) < 1e-5  # sqrt(0.81 * 1.0)
    cx, cy = (col + 0.5) * s, (row + 0.5) * s
    assert abs((b.x1 + b.x2) / 2 - cx) < 1e-3
    assert abs((b.y1 + b.y2) / 2 - cy) < 1e-3
    assert abs((b.x2 - b.x1) - 32.0) < 1e-3  # exp(log 4)*8
    assert abs((b.y2 - b.y1) - 16.0) < 1e-3


def test_decode_yunet_threshold_filters_low_scores():
    outputs = _empty_outputs()
    outputs["cls_16"][0, 5, 0] = 0.3
    outputs["obj_16"][0, 5, 0] = 0.3  # score = 0.3 < 0.6
    assert decode_yunet(outputs, score_thresh=0.6) == []


# ── SFace 매칭 ────────────────────────────────────────────────

def test_cosine_similarity_basics():
    a = np.array([1.0, 0.0], dtype=np.float32)
    assert abs(cosine_similarity(a, a) - 1.0) < 1e-6
    assert abs(cosine_similarity(a, np.array([0.0, 1.0], dtype=np.float32))) < 1e-6
    assert cosine_similarity(a, np.zeros(2, dtype=np.float32)) == 0.0


def test_best_match_returns_highest_above_threshold():
    emb = np.array([1.0, 0.0, 0.0], dtype=np.float32)
    registered = [
        ("낮은유사도", np.array([0.3, 0.95, 0.0], dtype=np.float32)),
        ("홍길동", np.array([0.9, 0.1, 0.0], dtype=np.float32)),
    ]
    match = best_match(emb, registered, threshold=0.363)
    assert match is not None
    assert match[0] == "홍길동"


def test_best_match_below_threshold_is_unregistered():
    emb = np.array([1.0, 0.0], dtype=np.float32)
    registered = [("직교인물", np.array([0.0, 1.0], dtype=np.float32))]
    assert best_match(emb, registered, threshold=0.363) is None
    assert best_match(emb, [], threshold=0.363) is None


# ── detection_cache ──────────────────────────────────────────

def _box(label, kind):
    return detection_cache.OverlayBox(x=1, y=2, w=3, h=4, label=label, kind=kind, alert=False)


def test_detection_cache_merge_keeps_other_kinds(monkeypatch):
    detection_cache._latest.clear()
    detection_cache.merge_latest(1, [_box("차량", "vehicle")])
    detection_cache.merge_latest(1, [_box("사람", "person")])
    boxes = detection_cache.all_latest()[1]["boxes"]
    assert {b["kind"] for b in boxes} == {"vehicle", "person"}

    # 같은 kind는 최신으로 대체
    detection_cache.merge_latest(1, [_box("사람2", "person")])
    labels = [b["label"] for b in detection_cache.all_latest()[1]["boxes"] if b["kind"] == "person"]
    assert labels == ["사람2"]


def test_detection_cache_stale_entries_expire(monkeypatch):
    detection_cache._latest.clear()
    detection_cache.set_latest(1, [_box("차량", "vehicle")])
    monkeypatch.setattr(detection_cache.time, "time",
                        lambda: detection_cache._latest[1]["ts"] + detection_cache.STALE_AFTER_SEC + 1)
    assert detection_cache.all_latest() == {}


def test_make_box_converts_to_percent_and_clamps():
    b = detection_cache.make_box(Box(-10, 50, 210, 150, 0.9), img_w=200, img_h=200,
                                 label="x", kind="vehicle")
    assert b["x"] == 0.0  # 음수 좌표 클램프
    assert b["y"] == 25.0
    assert b["w"] == 100.0  # 폭 클램프
    assert b["h"] == 50.0


# ── annotate ─────────────────────────────────────────────────

def test_annotate_returns_decodable_jpeg_data_url():
    img = Image.new("RGB", (1280, 720), (10, 10, 10))
    url = annotate_to_data_url(img, [DrawBox(100, 100, 400, 300, "차량 90%"),
                                     DrawBox(500, 200, 700, 500, "미등록", highlight=True)])
    assert url.startswith("data:image/jpeg;base64,")
    raw = base64.b64decode(url.split(",", 1)[1])
    out = Image.open(io.BytesIO(raw))
    assert out.format == "JPEG"
    assert max(out.size) <= 640  # MAX_SIDE 축소 확인


# ── face_enrollment ──────────────────────────────────────────

def test_decode_image_accepts_data_url_and_raw_base64():
    raw = b"jpegbytes"
    b64 = base64.b64encode(raw).decode()
    assert _decode_image(b64) == raw
    assert _decode_image("data:image/jpeg;base64," + b64) == raw


# ── face_runner 라벨/상태 ─────────────────────────────────────

def test_face_runner_track_label_states():
    from app.runners.face_runner import FaceState, _track_label

    # 판정 전
    label, alert = _track_label(FaceState(), face_active=True, mask_active=False)
    assert label == "확인중" and alert is False

    # 등록 인물 + 마스크 착용
    s = FaceState(name="홍길동", face_checked=True, masked=True)
    label, alert = _track_label(s, face_active=True, mask_active=True)
    assert label == "홍길동 · 마스크" and alert is False

    # 미등록 + 마스크 미착용 -> 경고
    s = FaceState(name=None, face_checked=True, masked=False)
    label, alert = _track_label(s, face_active=True, mask_active=True)
    assert label == "미등록 · 마스크 미착용" and alert is True

    # 마스크 전용 모드
    s = FaceState(masked=False)
    label, alert = _track_label(s, face_active=False, mask_active=True)
    assert label == "마스크 미착용" and alert is True
