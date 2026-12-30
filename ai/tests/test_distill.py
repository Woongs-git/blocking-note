import random

import torch

from script_review.distill import TEMPERATURE, folds_of, soft_loss, views
from script_review.train import batches, train, without_blanks
from script_review.model import Vocab


def script(count, **more):
    return {"lines": [{"name": "민수" if i % 2 else None, "text": f"가자 {i}", "label": "speech" if i % 2 else "direction"} for i in range(count)]} | more


def with_soft(lines):
    """칸마다 다른 숫자를 넣어, 어느 칸에서 꺼냈는지 알아본다. [줄][앞 이름이 보이나][뒤 이름이 보이나][종류]"""
    return [line | {"soft": [[[i * 100 + p * 10 + n] * 3 for n in (0, 1)] for p in (0, 1)]} for i, line in enumerate(lines)]


def test_모든_줄은_세_묶음_가운데_하나에_들어간다():
    folds = folds_of([list(range(200)), list(range(10))])
    assert [len(f) for f in folds] == [200, 10]
    assert folds[0][:64] == [0] * 64 and folds[0][64] == 1 and folds[0][199] == 0 and folds[1] == [1] * 10


def test_앞뒤_이름이_보이는지에_따라_네_가지로_묻는다():
    lines = without_blanks(script(3))
    asked = views(lines, 1)  # 가운데 줄의 앞뒤에는 이름이 없다
    assert asked[0][0] == asked[1][1]
    lines[0]["name"] = lines[2]["name"] = "지영"
    asked = views(lines, 1)
    assert [asked[p][n][1] for p in (0, 1) for n in (0, 1)] == [
        "가자 0 / 가자 2", "가자 0 / [이름] 가자 2", "[이름] 가자 0 / 가자 2", "[이름] 가자 0 / [이름] 가자 2"]


def test_가린_줄에_맞는_답을_꺼내고_자른_자리의_옆줄도_본다():
    lines = with_soft(without_blanks(script(200)))
    vocab = Vocab.build([line["text"] for line in lines])
    seen = 0
    for chars, signs, target, soft in batches([lines], vocab, random.Random(1)):
        for scene in range(len(target)):
            for k in range(1, target.shape[1] - 1):
                if target[scene, k] == -100:
                    continue
                code = int(soft[scene, k, 0]) % 100
                assert code == int(signs[scene, k - 1, 0]) * 10 + int(signs[scene, k + 1, 0])
                seen += 1
    assert seen > 50


def test_선생님이_있어도_가리는_줄과_묶는_순서는_그대로다():
    lines = without_blanks(script(200))
    vocab = Vocab.build([line["text"] for line in lines])
    plain = list(batches([lines], vocab, random.Random(3)))
    taught = list(batches([with_soft(lines)], vocab, random.Random(3)))
    assert all(torch.equal(a[i], b[i]) for a, b in zip(plain, taught) for i in range(3))
    assert plain[0][3] is None


def test_선생님과_똑같이_답하면_벌점이_없고_문제가_아닌_줄은_보지_않는다():
    teacher = torch.tensor([[[2.0, 0.0, -1.0], [5.0, 5.0, 5.0]]])
    target = torch.tensor([[0, -100]])
    assert soft_loss(teacher.clone(), teacher, target).item() < 1e-6
    wrong = teacher.clone()
    wrong[0, 1] = torch.tensor([9.0, 0.0, 0.0])
    assert soft_loss(wrong, teacher, target).item() < 1e-6
    wrong[0, 0] = torch.tensor([-1.0, 0.0, 2.0])
    assert soft_loss(wrong, teacher, target).item() > 0.1
    assert TEMPERATURE == 2


def test_선생님의_답으로도_학습된다():
    # 선생님의 답은 점수(로짓)다. 정답과 같은 쪽을 가리키게 한다
    taught = script(40)
    taught["lines"] = [line | {"soft": [[[4, 0, 0] if line["name"] else [0, 4, 0]] * 2] * 2} for line in taught["lines"]]
    reviewer = train([taught], [script(40)], True, seed=1, epochs=2)
    assert len(reviewer.predict(script(4))) == 4
