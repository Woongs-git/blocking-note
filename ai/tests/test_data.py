from script_review.data import hide_names, rule_answers, split_works


def make(rows):
    """(이름, 글) 목록 → 대본. 이름이 없으면 None"""
    return {
        "names": sorted({name for name, _ in rows if name}),
        "lines": [
            {"raw": f"{name}: {text}" if name else text, "text": text, "name": name, "label": "speech" if name else None}
            for name, text in rows
        ],
    }


def test_작품이_연습과_시험에_섞이지_않는다():
    works = [{"title": f"{a}{i}", "author": a} for a in "가나다라" for i in range(10)]
    split = split_works(works)
    assert len(split) == 40 and set(split.values()) == {"train", "val", "test"}
    held = [a for a in "가나다라" if all(split[f"{a}{i}"] == "test" for i in range(10))]
    assert len(held) == 1  # 작가 한 명은 통째로 시험용
    assert split == split_works(works)


def test_작품이_적어도_검사와_시험에_하나씩은_간다():
    split = split_works([{"title": str(i), "author": str(i)} for i in range(7)])
    assert sorted(split.values()) == ["test"] + ["train"] * 5 + ["val"]


def test_이름을_가리면_규칙도_이름을_못_본다():
    script = make([("민수", "우산 있어?"), ("지영", "없어."), ("민수", "그럼 뛰자")])
    assert [a["name"] for a in rule_answers(script, {2})] == ["민수", "지영", None]


def test_이름이_있는_대사만_가린다():
    script = make([("민수", "가"), (None, "비가 온다.")] * 50)
    hidden = hide_names(script, 0.3, seed=1)
    assert 0 < len(hidden) < 50 and all(script["lines"][i]["name"] for i in hidden)
    assert hidden == hide_names(script, 0.3, seed=1)


def test_지어낸_장면은_연습에만_쓴다():
    real = [{"title": str(i), "author": str(i)} for i in range(7)]
    made = [{"title": f"지어낸 {i}", "author": "Claude", "madeUp": True} for i in range(20)]
    split = split_works(real + made)
    assert all(split[work["title"]] == "train" for work in made)
    assert {title: split[title] for title in map(str, range(7))} == split_works(real)
