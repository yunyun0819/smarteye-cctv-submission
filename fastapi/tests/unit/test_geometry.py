from app.vision.geometry import point_in_polygon, side_of_line


def test_side_of_line_opposite_sides():
    # 수직선 x=5 기준 좌/우
    left = side_of_line(0, 0, 5, -10, 5, 10)
    right = side_of_line(10, 0, 5, -10, 5, 10)
    assert left != right
    assert left != 0 and right != 0


def test_side_of_line_on_line_is_zero():
    assert side_of_line(5, 0, 5, -10, 5, 10) == 0


def test_point_in_polygon_square():
    square = [(0, 0), (10, 0), (10, 10), (0, 10)]
    assert point_in_polygon(5, 5, square) is True
    assert point_in_polygon(15, 5, square) is False


def test_point_in_polygon_requires_at_least_3_points():
    assert point_in_polygon(1, 1, [(0, 0), (1, 1)]) is False
    assert point_in_polygon(1, 1, None) is False


def test_point_in_polygon_boundary_cases():
    triangle = [(0, 0), (10, 0), (5, 10)]
    assert point_in_polygon(5, 5, triangle) is True
    assert point_in_polygon(9, 9, triangle) is False
