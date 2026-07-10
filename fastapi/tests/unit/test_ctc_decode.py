import unicodedata

import numpy as np

from app.vision.lpr.ocr import ctc_greedy_decode


def _onehot_timesteps(indices: list[int], num_classes: int) -> np.ndarray:
    """argmax가 주어진 indices 시퀀스가 되도록 만든 합성 [seq_len, num_classes] 배열."""
    seq_len = len(indices)
    arr = np.zeros((seq_len, num_classes), dtype=np.float32)
    for t, idx in enumerate(indices):
        arr[t, idx] = 1.0
    return arr


def test_ctc_decode_removes_blank_and_consecutive_duplicates():
    # dict: [blank, "가", "나", " "]
    char_dict = ["", "가", "나", " "]
    # 0=blank, 1,1(중복제거),0(blank),2 -> "가나"
    timesteps = _onehot_timesteps([0, 1, 1, 0, 2], num_classes=4)
    assert ctc_greedy_decode(timesteps, char_dict) == "가나"


def test_ctc_decode_jamo_sequence_is_nfc_normalized():
    # 조합형 자모: 초성 U+1100(ㄱ) + 중성 U+1161(ㅏ) -> NFC 정규화 시 완성형 '가'가 되어야 함
    # (호환 자모 U+3131/U+314F는 NFC로 조합되지 않으므로 반드시 조합용 코드포인트를 써야 함)
    choseong_g, jungseong_a = "ᄀ", "ᅡ"
    char_dict = ["", choseong_g, jungseong_a]
    timesteps = _onehot_timesteps([1, 2], num_classes=3)
    decoded = ctc_greedy_decode(timesteps, char_dict)
    assert decoded == "가"
    assert unicodedata.normalize("NFC", choseong_g + jungseong_a) == "가"


def test_ctc_decode_all_blank_returns_empty_string():
    char_dict = ["", "가"]
    timesteps = _onehot_timesteps([0, 0, 0], num_classes=2)
    assert ctc_greedy_decode(timesteps, char_dict) == ""


def test_ctc_decode_repeated_char_separated_by_blank_kept_twice():
    char_dict = ["", "가"]
    # 1,0,1 -> blank가 사이에 있으면 중복 제거 대상이 아니므로 "가가"
    timesteps = _onehot_timesteps([1, 0, 1], num_classes=2)
    assert ctc_greedy_decode(timesteps, char_dict) == "가가"
