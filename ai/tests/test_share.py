import random

from script_review.model import Vocab
from script_review.train import batches, without_blanks


def asked(**more):
    """이름 있는 대사 100줄 가운데 문제로 나온 줄의 수"""
    lines = without_blanks({"lines": [{"text": "가자", "name": "민수", "label": "speech"}] * 100})
    return sum(int((target != -100).sum()) for _, _, target, _ in batches([lines], Vocab("가자"), random.Random(1), **more))


def test_정한_비율만큼_이름을_가려_문제로_낸다():
    assert asked() == 30  # 정하지 않으면 4차와 같다
    assert asked(share=0.5) == 50
