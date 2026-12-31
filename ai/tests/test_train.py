import torch

from script_review.model import ScriptModel, Vocab
from script_review.train import Reviewer, questions, steady, tensors, train, without_blanks


def toy():
    """대사는 "~니?", 지문은 "~한다.", 음향·조명은 "~소리."로 끝나는 60줄"""
    lines = []
    for i in range(20):
        thing = "가나다라마바사아자차"[i % 10] * 3
        lines += [{"text": f"{thing} 갔니?", "name": "민수", "label": "speech"},
                  {"text": f"{thing} 퇴장한다.", "name": None, "label": "direction"},
                  {"text": f"{thing} 종소리.", "name": None, "label": "cue"}]
    return {"title": "연습", "lines": lines}


def test_작은_대본을_외울_수_있다():
    # 외우지도 못하면 모델이나 학습 코드가 잘못된 것이다
    script = toy()
    reviewer = train([script] * 8, [script], context=True, seed=1, epochs=40)
    hidden = {i for i, line in enumerate(script["lines"]) if line["name"]}
    right = [guess == line["label"] for (guess, _), line in zip(reviewer.predict(script, hidden), script["lines"])]
    assert sum(right) >= 57


def test_이름이_보이는_줄과_정답이_없는_줄은_문제로_내지_않는다():
    lines = [{"text": "가", "name": "민수", "label": "speech"}, {"text": "나", "name": "민수", "label": "speech"},
             {"text": "3", "name": None, "label": "skip"}, {"text": "다", "name": None, "label": None},
             {"text": "라", "name": None, "label": "cue"}]
    _, signs, target = tensors(without_blanks({"lines": lines}), {1}, Vocab("가나다라"))
    assert target.tolist() == [-100, 0, -100, -100, 2]
    assert signs[:, 0].tolist() == [1, 0, 0, 0, 0]  # 가린 줄은 이름이 없는 것처럼 보인다
    assert questions(lines, {1}) == [1, 4]


def test_저장했다가_열어도_답이_같다(tmp_path):
    script = toy()
    script["lines"].insert(3, {"text": "", "name": None, "label": None})
    reviewer = train([script], [script], context=True, seed=1, epochs=2)
    reviewer.save(tmp_path / "model.pt")
    answers = reviewer.predict(script)
    assert Reviewer.load(tmp_path / "model.pt").predict(script) == answers
    assert len(answers) == 61 and answers[3] is None  # 빈 줄에는 답이 없다


def test_문제가_몇_줄뿐인_종류는_모델을_고를_때_보지_않는다():
    # 음향·조명이 2줄뿐이면, 우연히 하나 맞힌 순간의 모델을 고르게 된다
    got = {"speech": {"f1": 0.9, "total": 295}, "direction": {"f1": 0.7, "total": 42}, "cue": {"f1": 0.0, "total": 2}, "macro": 0.53}
    assert abs(steady(got) - 0.8) < 1e-9
    few = {label: {"f1": 1.0, "total": 3} for label in ("speech", "direction", "cue")} | {"macro": 0.4}
    assert steady(few) == 0.4  # 모두 적으면 셋의 평균을 그대로 쓴다


def test_빈_줄은_빼고_다음_줄에_신호를_남긴다():
    lines = [{"text": text, "name": None, "label": None} for text in ["가", "나", "", "", "다", "라"]]
    kept = without_blanks({"lines": lines})
    assert [(line["text"], line["gap"]) for line in kept] == [("가", True), ("나", False), ("다", True), ("라", False)]
    _, signs, _ = tensors(kept, set(), Vocab("가나다라"))
    assert signs[:, 1].tolist() == [1, 0, 1, 0]


def test_크기와_가리는_비율을_바꾼_모델도_저장했다가_열면_답이_같다(tmp_path):
    script = {"names": [], "lines": [{"text": text, "name": None, "label": label} for text, label in [("비가 온다", "cue"), ("앉는다", "direction")] * 6]}
    reviewer = train([script], [script], True, 1, epochs=1, hidden=16, dropout=0.1)
    assert reviewer.model.read_chars.hidden_size == reviewer.model.read_lines.hidden_size == 16
    assert reviewer.model.dropout.p == 0.1
    reviewer.save(tmp_path / "a.pt")
    assert Reviewer.load(tmp_path / "a.pt").predict(script) == reviewer.predict(script)


def test_크기를_적지_않은_옛_파일은_64로_연다(tmp_path):
    vocab = Vocab("가나")
    model = ScriptModel(len(vocab), True)
    torch.save({"chars": "가나", "context": True, "weights": model.state_dict()}, tmp_path / "old.pt")
    assert Reviewer.load(tmp_path / "old.pt").model.read_chars.hidden_size == 64
