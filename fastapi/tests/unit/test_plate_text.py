import pytest

from app.vision.lpr.plate_text import extract_korean_plate, fix_numeric_misread


def test_fix_numeric_misread_replaces_lookalike_chars():
    assert fix_numeric_misread("O1I2Z3S4G5B6Ql") == "01122354658601"


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("12가3456", "12가3456"),
        ("123나6789", "123나6789"),
        ("  12 가 3456  ", "12가3456"),
    ],
)
def test_strict_match_cases(raw, expected):
    assert extract_korean_plate(raw) == expected


def test_misread_correction_then_strict_match():
    # O->0, I->1 보정 후 STRICT 매칭 성공해야 함
    assert extract_korean_plate("I2가345G") == "12가3456"


def test_loose_match_with_surrounding_noise():
    # 앞뒤에 잡음이 섞여 있어도 LOOSE 패턴으로 추출 후 보정
    assert extract_korean_plate("차량번호: 12가3456 입니다") == "12가3456"


def test_no_match_returns_empty_string():
    assert extract_korean_plate("전혀 관계없는 문자열") == ""
    assert extract_korean_plate("") == ""
    assert extract_korean_plate("   ") == ""


def test_three_digit_prefix():
    assert extract_korean_plate("123허4567") == "123허4567"
