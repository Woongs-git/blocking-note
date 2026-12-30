from script_review.koelectra import with_neighbors


def lines(*rows):
    return [{"name": name, "text": text, "label": "speech", "gap": gap} for name, text, gap in rows]


def test_앞뒤_줄을_주되_이름은_가린다():
    script = lines(("민수", "우산 있어?", True), (None, "그럼 뛰자", False), ("지영", "좋아", False))
    assert with_neighbors(script, 1, set()) == ("그럼 뛰자", "[이름] 우산 있어? / [이름] 좋아")
    assert with_neighbors(script, 1, {0}) == ("그럼 뛰자", "우산 있어? / [이름] 좋아")


def test_앞에_빈_줄이_있었는지도_알려_준다():
    # 우리 모델도 이 신호를 받으므로, 똑같이 줘야 공평하다
    script = lines(("민수", "가자", True), (None, "사이", True))
    assert with_neighbors(script, 1, set()) == ("[빈줄] 사이", "[이름] 가자 / ")
