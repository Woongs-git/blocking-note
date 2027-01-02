import random

import pytest

from moves.data import examples, fill, parse, split

WORDS = {"사람": {"\ue000": 1}, "곳": {"소파": 1, "문": 1, "거실": 1}, "간다": {"간다": 1, "가 줘": 1}}
MOVE = "{누:사람}(이/가) {도:곳} {곁:뒤}(으로/로) {:간다}"


def named(sentence):
    letters = sentence["text"]
    return [(span["label"], letters[span["start"]:span["end"]]) for span in sentence["spans"]]


def test_이름표가_넣은_낱말을_가리킨다():
    for seed in range(200):
        sentence = fill(MOVE, WORDS, random.Random(seed))
        (who, name), (to, place), (beside, side) = named(sentence)
        assert (who, name, to, beside, side) == ("who", "\ue000", "to", "beside", "뒤")
        assert place in WORDS["곳"]


def test_조사는_받침을_따라간다():
    texts = {fill("{도:곳}(으로/로)", WORDS, random.Random(seed), messy=0)["text"] for seed in range(50)}
    assert texts == {"소파로", "문으로", "거실로"}  # ㄹ 받침은 "로"


def test_낱말_묶음이_아니면_적힌_글_그대로():
    assert named(fill("{누:모두} {도:퇴장}한다", WORDS, random.Random(1), messy=0)) == [("who", "모두"), ("to", "퇴장")]


def test_모르는_이름표는_오류():
    with pytest.raises(ValueError):
        parse("{뭐:사람} 간다")


def test_같은_씨앗이면_같은_문장이고_움직이지_않는_말이_섞인다():
    made = examples([MOVE], ["{:사람}(이/가) {:곳}(을/를) 본다"], WORDS, 300, random.Random(1))
    assert made == examples([MOVE], ["{:사람}(이/가) {:곳}(을/를) 본다"], WORDS, 300, random.Random(1))
    assert 60 < sum(not sentence["spans"] for sentence in made) < 140


def test_점검용_틀은_연습용에_없다():
    templates = [f"{i}번 틀" for i in range(50)]
    learn, check = split(templates)
    assert len(check) == 5 and sorted(learn + check) == sorted(templates)


def test_틀을_더해도_지난번_점검용_틀은_점검용으로_남는다():
    old, new = [f"{i}번 틀" for i in range(50)], [f"새 {i}번 틀" for i in range(20)]
    (learn, check), (learn_all, check_all) = split(old), split(old + new, old=50)
    assert check_all[:5] == check and learn_all[:45] == learn
    assert check_all[5:] == ["새 4번 틀", "새 9번 틀", "새 14번 틀", "새 19번 틀"]  # 다섯에 하나라 유형마다 들어간다
