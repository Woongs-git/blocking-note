from collections import Counter

from train_models import hold_out


def work(title, count=50):
    return {"title": title, "lines": [{"text": f"{title} {i}", "name": None, "label": "cue"} for i in range(count)]}


def test_요즘_대본의_끝_5분의_1과_지어낸_장면_6분의_1을_점검용으로_뺀다():
    scenes = [work(f"지어낸 장면: {i}") for i in range(12)]
    learn, check = hold_out([work("옛 희곡")] + scenes, [work("요즘", 100)])
    lines = lambda works: Counter(line["text"] for w in works for line in w["lines"])
    assert not lines(learn) & lines(check)  # 연습과 점검에 같은 줄이 없다
    assert sum(lines(learn).values()) + sum(lines(check).values()) == 13 * 50 + 100  # 잃어버린 줄도 없다
    assert [len(w["lines"]) for w in check if w["title"] == "요즘"] == [20]
    assert sum(w["title"].startswith("지어낸 장면") for w in check) == 2
    assert "옛 희곡" in [w["title"] for w in learn]


def test_뽑을_때마다_같은_장면이_나온다():
    works = [work(f"지어낸 장면: {i}") for i in range(12)]
    assert hold_out(works, [])[1] == hold_out(works, [])[1]
