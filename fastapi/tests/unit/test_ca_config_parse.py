from app.schemas.ca_config import parse_ca_config


def test_parse_none_returns_empty_config():
    cfg = parse_ca_config(None)
    assert cfg.mode is None
    assert cfg.line is None


def test_parse_empty_string_returns_empty_config():
    cfg = parse_ca_config("   ")
    assert cfg.mode is None


def test_parse_malformed_json_does_not_raise():
    cfg = parse_ca_config("{not valid json")
    assert cfg.mode is None


def test_parse_pairing_mode():
    raw = '{"mode":"pairing","pairCameraId":5,"direction":"exit"}'
    cfg = parse_ca_config(raw)
    assert cfg.mode == "pairing"
    assert cfg.pairCameraId == 5
    assert cfg.direction == "exit"


def test_parse_line_and_zone_points():
    raw = '{"mode":"single","line":[{"x":10,"y":20},{"x":30,"y":40}],"zone":[{"x":0,"y":0},{"x":100,"y":0},{"x":100,"y":100}],"thresholdSeconds":30}'
    cfg = parse_ca_config(raw)
    assert cfg.mode == "single"
    assert len(cfg.line) == 2
    assert cfg.line[0].x == 10
    assert len(cfg.zone) == 3
    assert cfg.thresholdSeconds == 30


def test_parse_ignores_unknown_fields():
    raw = '{"mode":"single","unknownField":"whatever"}'
    cfg = parse_ca_config(raw)
    assert cfg.mode == "single"
