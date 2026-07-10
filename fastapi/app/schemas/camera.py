"""camera / camera_ai 테이블 row에 대응하는 dataclass (CameraVO/CameraAiVO 포팅)."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CameraRow:
    c_id: int
    u_id: str
    rtsp: str
    c_status: str


@dataclass(frozen=True)
class CameraAiRow:
    ca_id: int
    c_id: int
    ca_type: int
    ca_number: int
    is_active: bool
    ca_sensitivity: int | None
    ca_config: str | None
