"""[taemin] 낙상 감지 시작/중지 요청·응답 스키마 (Spring AiFilterService.startFallDetect 연동)"""
from pydantic import BaseModel, Field


class FallStartRequest(BaseModel):
    cameraId: int = Field(..., description="카메라 ID")
    rtspUrl: str = Field(..., description="RTSP 스트림 URL")
    callbackUrl: str = Field(..., description="낙상 감지 시 Spring Boot 콜백 URL (알림 발송용)")
    eventIngestUrl: str | None = Field(default=None, description="낙상 감지 시 이벤트 로그 적재용 콜백 URL")


class FallStartResponse(BaseModel):
    success: bool
    message: str
    cameraId: int
