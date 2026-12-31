import json

from moves.score import marked, score, sheet

WHO, TO = {"label": "who", "start": 0, "end": 1}, {"label": "to", "start": 3, "end": 5}


def test_모두_맞으면_맞힌_수가_전체와_같다():
    got = score([[WHO, TO], []], [[WHO, TO], []])
    assert (got["exact"], got["total"], got["wrong_path"], got["f1"]["to"]) == (2, 2, 0, 1)


def test_한_글자만_어긋나도_틀린_문장이고_틀린_길이다():
    got = score([[WHO, TO]], [[WHO, {**TO, "end": 4}]])
    assert (got["exact"], got["wrong_path"], got["f1"]["who"], got["f1"]["to"]) == (0, 1, 1, 0)


def test_이동이_아닌_말에_도착을_적으면_틀린_길이다():
    assert score([[]], [[TO]])["wrong_path"] == 1


def test_아무것도_안_적으면_틀린_길은_아니다():
    got = score([[WHO, TO]], [[]])
    assert (got["exact"], got["wrong_path"]) == (0, 0)


def test_이름표를_적은_글에서_글과_자리를_꺼낸다():
    assert marked("{누:\ue000}가 {도:다운 센터}로") == ("\ue000가 다운 센터로", [WHO, {"label": "to", "start": 3, "end": 8}])


def test_한_글자_이름도_가리고_정답의_자리를_맞춘다(tmp_path):
    path = tmp_path / "said.json"
    path.write_text(json.dumps({"people": ["윤", "지훈"], "groups": [], "pieces": ["소파"], "sentences": ["{누:윤} {누:지훈} {도:소파}로 간다"]}))
    texts, gold = sheet(path)
    assert texts == ["\ue000 \ue000 \ue002로 간다"]
    assert [(s["label"], s["start"], s["end"]) for s in gold[0]] == [("who", 0, 1), ("who", 2, 3), ("to", 4, 5)]
