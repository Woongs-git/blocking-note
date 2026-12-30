from kaggle_files import safe_data
from script_review.model import ScriptModel, Vocab
from script_review.train import Reviewer, mentions, tensors, without_blanks


def test_줄_속에_배역_이름이_나오는지_본다():
    names = ["서연", "박 씨", "강"]
    assert mentions("서연, 창문을 연다", names) and mentions("그때 박씨가 들어온다", names)
    assert not mentions("창문 좀 열어 줘", names)
    assert not mentions("강가에 앉는다", names)  # 한 글자 이름은 다른 말에도 섞여 있어서 보지 않는다


def test_세_번째_신호가_배역_이름이다():
    script = {"names": ["서연"], "lines": [{"text": text, "name": name, "label": "speech"} for text, name in
                                         [("서연, 앉는다", None), ("좋아", "서연"), ("서연아", "민수")]]}
    _, signs, _ = tensors(without_blanks(script), {2}, Vocab("서연"))
    assert signs[:, 2].tolist() == [1, 0, 1]  # 말하는 사람의 이름이 아니라 글 속의 이름을 본다


def test_이름을_지운_연습_자료에도_신호는_남는다():
    works = [{"title": "가", "names": ["서연"], "lines": [{"text": "서연, 앉는다", "name": None, "label": "direction"}]}]
    [work] = safe_data(works, {"가": "train"})
    assert "names" not in work and without_blanks(work)[0]["cast"]


def test_신호가_둘인_옛_모델도_열린다(tmp_path):
    vocab = Vocab("가나다")
    script = {"names": ["가나"], "lines": [{"text": "가나다", "name": None, "label": "speech"}] * 2}
    for count in (2, 3):
        old = Reviewer(vocab, ScriptModel(len(vocab), True, signs=count))
        old.save(tmp_path / "m.pt")
        assert Reviewer.load(tmp_path / "m.pt").predict(script) == old.predict(script)
