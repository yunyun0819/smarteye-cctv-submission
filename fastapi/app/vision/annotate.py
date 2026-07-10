"""이벤트 스냅샷용 프레임 주석(박스+라벨) 렌더링.

이벤트 발행 시 검출 결과를 그린 JPEG를 base64 data URL로 만들어 Spring 콜백의
imageUrl로 넘긴다(→ event_log.el_image_url에 그대로 저장). DB 용량을 위해
긴 변 MAX_SIDE로 축소 후 JPEG_QUALITY로 압축한다.
"""

from __future__ import annotations

import base64
import io
from dataclasses import dataclass

from PIL import Image, ImageDraw, ImageFont

MAX_SIDE = 640
JPEG_QUALITY = 70

# 한글 라벨용 폰트 후보 (Windows 개발환경 → Docker/Linux 순). 전부 없으면 PIL 기본 폰트
# (한글 미지원, 박스는 정상 표시)로 폴백한다.
_FONT_CANDIDATES = [
    "C:/Windows/Fonts/malgun.ttf",
    "/usr/share/fonts/truetype/nanum/NanumGothic.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]

_font_cache: dict[int, ImageFont.ImageFont] = {}


def _load_font(size: int) -> ImageFont.ImageFont:
    if size not in _font_cache:
        font = None
        for path in _FONT_CANDIDATES:
            try:
                font = ImageFont.truetype(path, size)
                break
            except OSError:
                continue
        _font_cache[size] = font or ImageFont.load_default()
    return _font_cache[size]


@dataclass(frozen=True)
class DrawBox:
    """원본 이미지 픽셀 좌표 기준 박스 1개."""
    x1: float
    y1: float
    x2: float
    y2: float
    label: str
    highlight: bool = False  # 이벤트를 유발한 박스는 빨강, 나머지는 초록


def annotate_to_data_url(img: Image.Image, boxes: list[DrawBox]) -> str:
    """프레임에 박스/라벨을 그려 data:image/jpeg;base64,... 문자열로 반환."""
    scale = min(1.0, MAX_SIDE / max(img.width, img.height))
    out = img.copy() if scale == 1.0 else img.resize(
        (max(1, round(img.width * scale)), max(1, round(img.height * scale)))
    )
    draw = ImageDraw.Draw(out)
    font = _load_font(max(12, out.height // 30))

    for box in boxes:
        color = (239, 68, 68) if box.highlight else (34, 197, 94)
        x1, y1 = box.x1 * scale, box.y1 * scale
        x2, y2 = box.x2 * scale, box.y2 * scale
        draw.rectangle((x1, y1, x2, y2), outline=color, width=2)
        if box.label:
            tb = draw.textbbox((0, 0), box.label, font=font)
            tw, th = tb[2] - tb[0], tb[3] - tb[1]
            ty = y1 - th - 6 if y1 - th - 6 >= 0 else y1 + 2
            draw.rectangle((x1, ty, x1 + tw + 8, ty + th + 6), fill=color)
            draw.text((x1 + 4, ty + 2), box.label, fill=(255, 255, 255), font=font)

    buf = io.BytesIO()
    out.convert("RGB").save(buf, format="JPEG", quality=JPEG_QUALITY)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
