from app.vision.yolo_common import Box, iou, nms


def test_iou_identical_boxes_is_one():
    a = Box(0, 0, 10, 10, 0.9)
    assert abs(iou(a, a) - 1.0) < 1e-6


def test_iou_disjoint_boxes_is_zero():
    a = Box(0, 0, 10, 10, 0.9)
    b = Box(100, 100, 110, 110, 0.9)
    assert iou(a, b) == 0.0


def test_nms_suppresses_overlapping_lower_confidence_box():
    high = Box(0, 0, 10, 10, 0.9)
    overlapping_low = Box(1, 1, 11, 11, 0.5)  # high와 크게 겹침
    far = Box(100, 100, 110, 110, 0.4)  # 겹치지 않음
    kept = nms([overlapping_low, high, far], iou_thresh=0.45)
    assert high in kept
    assert far in kept
    assert overlapping_low not in kept
    assert len(kept) == 2


def test_nms_keeps_order_by_confidence_descending():
    a = Box(0, 0, 10, 10, 0.5)
    b = Box(100, 100, 110, 110, 0.9)
    kept = nms([a, b], iou_thresh=0.45)
    assert kept == [b, a]


def test_nms_empty_input():
    assert nms([], iou_thresh=0.45) == []
