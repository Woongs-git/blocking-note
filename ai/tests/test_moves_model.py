import random

import torch

from moves.model import TAGS, MoveTagger, best_path, spans_of, tags_of
from moves.train import Tagger, exact, learn, train
from script_review.model import Vocab


def test_글자마다_답_열세_개를_낸다():
    assert len(TAGS) == 13
    assert MoveTagger(50)(torch.randint(1, 50, (2, 20))).shape == (2, 20, 13)


def test_뒤에_채운_빈칸은_답을_바꾸지_않는다():
    model = MoveTagger(50).eval()
    text = torch.randint(1, 50, (1, 7))
    longer = torch.cat([text, torch.zeros(1, 5, dtype=torch.long)], dim=1)
    assert torch.allclose(model(text)[0], model(longer)[0, :7], atol=1e-6)


def test_이어지는_이름표는_시작_없이_나오지_않는다():
    chances = torch.full((2, 13), 0.01)
    chances[0, TAGS.index("O")] = 0.6
    chances[0, TAGS.index("B-to")] = 0.3
    chances[1, TAGS.index("I-to")] = 0.9
    assert [TAGS[i] for i in best_path(chances)] == ["B-to", "I-to"]  # 하나씩 고르면 O, I-to가 된다


def test_이름표를_글자마다_풀었다가_되돌린다():
    spans = [{"label": "who", "start": 0, "end": 1}, {"label": "to", "start": 1, "end": 4}, {"label": "to", "start": 4, "end": 6}]
    assert spans_of(tags_of(8, spans)) == spans


def test_작은_자료는_외울_수_있다(tmp_path):
    torch.manual_seed(1)
    sentences = [{"text": text, "spans": [{"label": label, "start": start, "end": end} for label, start, end in spans]} for text, spans in [
        ("\ue000가 문으로 간다", [("who", 0, 1), ("to", 3, 4)]), ("\ue000가 문을 본다", []),
        ("모두 퇴장", [("who", 0, 2), ("to", 3, 5)]), ("\ue000 뒤로 두 걸음", [("who", 0, 1), ("to", 2, 3), ("far", 5, 9)])]]
    vocab = Vocab.build([sentence["text"] for sentence in sentences], min_count=1)
    tagger = Tagger(vocab, MoveTagger(len(vocab)))
    optimizer = torch.optim.AdamW(tagger.model.parameters(), lr=0.01)
    for _ in range(80):
        learn(tagger, optimizer, sentences)
    assert exact(tagger, sentences) == 4

    tagger.save(tmp_path / "a.pt")
    texts = [sentence["text"] for sentence in sentences]
    assert Tagger.load(tmp_path / "a.pt").spans(texts) == tagger.spans(texts)


def test_학습은_점검용에서_가장_잘한_때로_되돌린다():
    words = {"사람": {"\ue000": 1}, "곳": {"문": 1, "소파": 1}}
    moves, stills = ["{누:사람}(이/가) {도:곳}(으로/로) 간다"] * 20, ["{:사람}(이/가) 웃는다"] * 10
    tagger, history = train(moves, stills, words, seed=1, epochs=3, count=200)
    assert len(history) == 3 and exact(tagger, tagger.check) == max(history)
