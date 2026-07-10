"""[taemin] 낙상/발작/장시간낙상/의식불명 감지 API (Spring AiFilterService 연동)"""
from fastapi import APIRouter

from app.fall_detection.detector import fall_detector
from app.fall_detection.schemas import FallStartRequest, FallStartResponse

router = APIRouter(tags=["fall-detection"])


@router.post("/fall-detect/start", response_model=FallStartResponse)
def fall_detect_start(req: FallStartRequest) -> FallStartResponse:
    started = fall_detector.start(req.cameraId, req.rtspUrl, req.callbackUrl, req.eventIngestUrl)
    if not started:
        return FallStartResponse(success=False, message="이미 감지 중인 카메라입니다.", cameraId=req.cameraId)
    return FallStartResponse(success=True, message="낙상 감지 시작", cameraId=req.cameraId)


@router.post("/fall-detect/stop/{camera_id}", response_model=FallStartResponse)
def fall_detect_stop(camera_id: int) -> FallStartResponse:
    stopped = fall_detector.stop(camera_id)
    if not stopped:
        return FallStartResponse(success=False, message="감지 중인 카메라가 없습니다.", cameraId=camera_id)
    return FallStartResponse(success=True, message="낙상 감지 중지", cameraId=camera_id)


@router.get("/fall-detect/status")
def fall_detect_status() -> dict:
    return fall_detector.status()
