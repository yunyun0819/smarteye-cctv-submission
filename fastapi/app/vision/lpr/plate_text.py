"""한국 번호판 정규식 검증 + OCR 오인식 보정 (LprDetector.java 포팅)."""

from __future__ import annotations

import re

KR_PLATE_CHARS = "가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주허하호바사아자배"
PLATE_STRICT = re.compile(rf"^\d{{2,3}}[{KR_PLATE_CHARS}]\d{{4}}$")
PLATE_LOOSE = re.compile(rf"(\d{{2,3}})\s*([{KR_PLATE_CHARS}])\s*(\d{{4}})")

_MISREAD_TABLE = str.maketrans(
    {
        "O": "0",
        "o": "0",
        "Q": "0",
        "I": "1",
        "l": "1",
        "|": "1",
        "Z": "2",
        "S": "5",
        "G": "6",
        "B": "8",
    }
)


def fix_numeric_misread(s: str) -> str:
    return s.translate(_MISREAD_TABLE)


def extract_korean_plate(raw: str) -> str:
    if not raw or not raw.strip():
        return ""

    no_space = re.sub(r"[\s\r\n]", "", raw)
    corrected = fix_numeric_misread(no_space)
    if PLATE_STRICT.match(corrected):
        return corrected

    # LOOSE 매칭은 원문(raw) 기준으로 재시도 (no_space 아님, springboot와 동일)
    m = PLATE_LOOSE.search(raw)
    if m:
        candidate = fix_numeric_misread(m.group(1)) + m.group(2) + fix_numeric_misread(m.group(3))
        if PLATE_STRICT.match(candidate):
            return candidate

    return ""
