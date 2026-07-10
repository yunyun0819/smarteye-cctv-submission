"""가상선 통과판정 / 폴리곤 내부판정.

ca_config의 line/zone 좌표는 0~100 상대좌표로 저장된다. 호출부에서:
- 가상선: line 2점을 픽셀로 변환(point/100*imgSize) 후 트랙 중심(픽셀)과 비교.
- 폴리곤: 트랙 중심(픽셀)을 상대좌표로 변환(center/imgSize*100) 후 zone(상대좌표)과 비교.
변환 방향이 서로 반대이니 그대로 유지할 것 (springboot GeometryUtil.java 포팅).
"""

from __future__ import annotations


def side_of_line(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> int:
    cross = (bx - ax) * (py - ay) - (by - ay) * (px - ax)
    if cross > 0:
        return 1
    if cross < 0:
        return -1
    return 0


def line_points_px(line_cfg: list | None, img_w: int, img_h: int) -> tuple[float, float, float, float] | None:
    """ca_config.line(0~100 상대좌표, 2점)을 픽셀 좌표로 변환한다."""
    if not line_cfg or len(line_cfg) < 2:
        return None
    a, b = line_cfg[0], line_cfg[1]
    if a.x is None or a.y is None or b.x is None or b.y is None:
        return None
    return (a.x / 100 * img_w, a.y / 100 * img_h, b.x / 100 * img_w, b.y / 100 * img_h)


def point_in_polygon(px: float, py: float, polygon: list[tuple[float, float]] | None) -> bool:
    if not polygon or len(polygon) < 3:
        return False
    inside = False
    n = len(polygon)
    j = n - 1
    for i in range(n):
        xi, yi = polygon[i]
        xj, yj = polygon[j]
        if (yi > py) != (yj > py) and px < (xj - xi) * (py - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside
