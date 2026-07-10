"""[taemin] 시스템 상태 API — GET /status (Spring MyPageController /api/mypage/ai-status 프록시 연동)

마이페이지 AI 서버 상태 카드가 기대하는 응답 형식:
{ ai_server, device, models: { xgboost, yolov8 }, gpu, active_cameras }
"""
from fastapi import APIRouter

from app.api.routes.fall_detection import fall_detector
from app.core.config import settings
from app.eventlog import online_learner
from app.fall_detection.detector import FallDetector

router = APIRouter(tags=["status"])


def _severity_model_loaded() -> bool:
    # 학습기 싱글턴이 이미 떠 있거나, 부트스트랩된 모델 파일이 디스크에 있으면 "준비됨"으로 본다.
    # (_get_learner()를 호출하면 상태 조회가 학습기 생성을 유발하므로 존재 여부만 확인)
    if online_learner._learner is not None:
        return True
    return (settings.MODELS_DIR / "online_xgboost.joblib").exists()


def _gpu_status() -> tuple[bool, dict]:
    try:
        import torch
        gpu_available = torch.cuda.is_available()
    except Exception:
        return False, {"available": False}

    gpu_info: dict = {"available": gpu_available}
    if not gpu_available:
        return False, gpu_info

    try:
        props = torch.cuda.get_device_properties(0)
        gpu_info["name"] = props.name
        gpu_info["memory_used_gb"] = round(torch.cuda.memory_allocated(0) / 1024 ** 3, 2)
        gpu_info["memory_total_gb"] = round(props.total_memory / 1024 ** 3, 2)
    except Exception:
        pass

    # GPU 사용률 / 온도 (pynvml 설치 시에만)
    try:
        import pynvml
        pynvml.nvmlInit()
        handle = pynvml.nvmlDeviceGetHandleByIndex(0)
        gpu_info["usage_percent"] = pynvml.nvmlDeviceGetUtilizationRates(handle).gpu
        gpu_info["temperature_c"] = pynvml.nvmlDeviceGetTemperature(handle, pynvml.NVML_TEMPERATURE_GPU)
    except Exception:
        pass

    return True, gpu_info


@router.get("/status")
def server_status() -> dict:
    gpu_available, gpu_info = _gpu_status()
    return {
        "ai_server": "online",
        "device": "cuda" if gpu_available else "cpu",
        "models": {
            "xgboost": "loaded" if _severity_model_loaded() else "unloaded",
            "yolov8": "loaded" if FallDetector._model is not None else "unloaded",
        },
        "gpu": gpu_info,
        "active_cameras": fall_detector.status()["count"],
    }
