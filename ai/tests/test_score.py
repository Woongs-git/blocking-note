import pytest

from script_review.score import bad_merges, review, scores

S, D, C = "speech", "direction", "cue"


def test_종류마다_점수를_낸다():
    got = scores([S, S, D, D], [S, D, D, D])
    assert got[S] == {"f1": pytest.approx(2 / 3), "right": 1, "total": 2}
    assert got[D]["f1"] == pytest.approx(0.8)
    assert got[C] == {"f1": None, "right": 0, "total": 0}
    assert got["macro"] == pytest.approx((2 / 3 + 0.8) / 2)


def test_정답이_없거나_뺀_줄은_채점하지_않는다():
    got = scores([S, None, "skip", D], [S, S, S, None])
    assert got[S] == {"f1": 1, "right": 1, "total": 1}
    assert got[D] == {"f1": 0, "right": 0, "total": 1}  # 규칙이 답을 못 낸 줄은 틀린 것이다


def test_검토한_결과를_센다():
    gold, rule = [S, S, D, C], [D, D, D, D]
    ai = [S, C, S, D]
    assert review(gold, rule, ai, [True, True, True, False]) == {
        "mistakes": 3, "caught": 2, "flags": 3, "true_flags": 2, "fixed": 1, "broken": 1}


def test_잘못_묶은_덩어리를_센다():
    assert bad_merges([S, D, S, None], [0, 0, 1, 1]) == 1
