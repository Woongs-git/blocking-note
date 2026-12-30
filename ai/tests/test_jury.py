import pytest

from script_review.train import Jury


class Fake:
    """줄마다 (대사, 지문, 음향·조명)의 확률을 정해 둔 모델"""
    def __init__(self, *chances):
        self.said = list(chances)

    def chances(self, script, hidden=frozenset()):
        return self.said


def test_셋의_확신을_평균_내어_가장_높은_답을_고른다():
    jury = Jury([Fake([0.10, 0.85, 0.05]), Fake([0.55, 0.40, 0.05]), Fake([0.20, 0.75, 0.05])])
    [(label, sure)] = jury.predict({"lines": [{}]})
    assert (label, sure) == ("direction", pytest.approx(2 / 3))


def test_표가_많아도_확신이_약하면_진다():
    jury = Jury([Fake([0.51, 0.49, 0]), Fake([0.51, 0.49, 0]), Fake([0.01, 0.99, 0])])
    assert jury.predict({"lines": [{}]})[0][0] == "direction"


def test_빈_줄에는_답하지_않는다():
    assert Jury([Fake(None), Fake(None)]).predict({"lines": [{}]}) == [None]
