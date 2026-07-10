from fastapi import APIRouter

from app.services import detection_cache, lpr_cache

router = APIRouter(prefix="/ai", tags=["cameras"])


@router.get("/lpr/latest")
def get_lpr_latest() -> dict[int, dict]:
    return {
        camera_id: {"plate": result.plate_text, "confidence": result.confidence}
        for camera_id, result in lpr_cache.all_latest().items()
    }


@router.get("/detections/latest")
def get_detections_latest() -> dict[int, dict]:
    """전체 카메라 최신 AI 검출 박스(백분율 좌표) — CCTV 타일 오버레이용.
    Spring이 /api/cameras/detections/latest로 프록시한다."""
    return {
        camera_id: {"boxes": det["boxes"], "ts": det["ts"]}
        for camera_id, det in detection_cache.all_latest().items()
    }
