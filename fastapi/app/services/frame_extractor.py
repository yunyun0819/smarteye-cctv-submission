"""RTSP 1프레임 캡처 (FrameExtractor.java 포팅).

매 호출마다 ffmpeg 서브프로세스를 새로 띄워 1프레임만 뽑는다(지속 스트림 디코딩 아님).
Java와 동일한 계약: 예외를 던지지 않고, 실패 시 빈 바이트를 반환한다.
"""

from __future__ import annotations

import asyncio
import logging

from app.core.config import settings

log = logging.getLogger(__name__)


async def extract_frame(rtsp_url: str) -> bytes:
    cmd = ["ffmpeg"]
    if rtsp_url.startswith(("rtsp://", "rtsps://")):
        cmd += ["-rtsp_transport", "tcp", "-stimeout", "3000000"]
    cmd += ["-i", rtsp_url, "-vframes", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1"]

    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL
        )
    except (OSError, FileNotFoundError, NotImplementedError) as e:
        # NotImplementedError: Windows에서 SelectorEventLoop 사용 시 서브프로세스 미지원
        log.warning("ffmpeg 프로세스 시작 실패: %s", e)
        return b""

    try:
        stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=settings.FFMPEG_TIMEOUT_SEC)
        return stdout or b""
    except asyncio.TimeoutError:
        proc.kill()
        await proc.wait()
        return b""
    except Exception as e:  # noqa: BLE001 - Java 원본과 동일하게 실패는 예외 없이 빈 바이트로 흡수
        log.warning("프레임 캡처 실패: %s", e)
        return b""
