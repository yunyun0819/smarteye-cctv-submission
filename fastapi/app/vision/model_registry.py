"""ONNX Runtime 세션 싱글턴. 앱 기동(lifespan) 시 1회 로드해 전역 공유한다.

onnxruntime InferenceSession.run()은 공식적으로 멀티스레드에서 동시 호출이 안전하므로,
세션 자체는 카메라별로 만들 필요 없이 하나씩만 유지하고 asyncio.to_thread로 호출만 분산한다.
"""

from __future__ import annotations

from pathlib import Path

import onnxruntime as ort


def _load_korean_dict(path: Path) -> list[str]:
    dict_ = [""]  # index 0 = CTC blank
    dict_ += [line for line in path.read_text(encoding="utf-8").splitlines() if line]
    dict_.append(" ")  # use_space_char
    return dict_


class ModelRegistry:
    def __init__(self, models_dir: Path) -> None:
        so = ort.SessionOptions()
        so.intra_op_num_threads = 2
        providers = ["CPUExecutionProvider"]

        self.lpr_session = ort.InferenceSession(
            str(models_dir / "license-plate-finetune-v1s.onnx"), so, providers=providers
        )
        self.ocr_session = ort.InferenceSession(
            str(models_dir / "paddle_ocr_rec.onnx"), so, providers=providers
        )
        self.yolo_session = ort.InferenceSession(
            str(models_dir / "yolov8n-vehicle.onnx"), so, providers=providers
        )
        self.face_det_session = ort.InferenceSession(
            str(models_dir / "face_detection_yunet_2023mar.onnx"), so, providers=providers
        )
        self.face_rec_session = ort.InferenceSession(
            str(models_dir / "face_recognition_sface_2021dec.onnx"), so, providers=providers
        )
        self.mask_session = ort.InferenceSession(
            str(models_dir / "sbd_mask.onnx"), so, providers=providers
        )
        self.fire_session = ort.InferenceSession(
            str(models_dir / "fire_yolov5s.onnx"), so, providers=providers
        )
        self.char_dict: list[str] = _load_korean_dict(models_dir / "korean_dict.txt")


registry: ModelRegistry | None = None


def init_registry(models_dir: Path) -> ModelRegistry:
    global registry
    registry = ModelRegistry(models_dir)
    return registry


def get_registry() -> ModelRegistry:
    if registry is None:
        raise RuntimeError("ModelRegistry가 초기화되지 않았습니다 (main.py lifespan에서 init_registry 호출 필요)")
    return registry
