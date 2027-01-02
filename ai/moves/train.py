"""말을 읽는 모델을 학습시킨다."""

import random

import torch
from torch import nn

from moves.data import examples, split
from moves.model import MoveTagger, best_path, spans_of, tags_of
from script_review.model import Vocab

LONGEST = 80  # 한 마디에서 읽는 글자 수. 앱도 같다


class Tagger:
    def __init__(self, vocab, model):
        self.vocab, self.model = vocab, model

    @torch.no_grad()
    def chances(self, texts):
        """글마다 [글자, 13]의 확률."""
        self.model.eval()
        found = self.model(self.vocab.encode(texts, LONGEST)).softmax(2)
        return [chance[:min(len(text), LONGEST)] for text, chance in zip(texts, found)]

    def spans(self, texts):
        """글마다 (이름표들, 확신)."""
        return [read(chances) for chances in self.chances(texts)]

    def save(self, path):
        torch.save({"chars": self.vocab.chars, "weights": self.model.state_dict()}, path)

    @classmethod
    def load(cls, path):
        saved = torch.load(path, map_location="cpu", weights_only=True)
        vocab = Vocab(saved["chars"])
        model = MoveTagger(len(vocab))
        model.load_state_dict(saved["weights"])
        return cls(vocab, model)


def read(chances):
    """(이름표들, 확신). 확신은 가장 자신 없는 글자의 확률이다. 한 글자만 틀려도 길이 달라지기 때문이다."""
    path = best_path(chances)
    return spans_of(path), min(float(chance[tag]) for chance, tag in zip(chances, path))


def exact(tagger, sentences):
    """이름표가 모두 맞은 문장의 수."""
    answers = tagger.spans([sentence["text"] for sentence in sentences])
    return sum(spans == sentence["spans"] for (spans, _), sentence in zip(answers, sentences))


# %% 한 묶음 배우기 | 문제를 풀고, 틀린 만큼 숫자를 조금 고친다.
def learn(tagger, optimizer, sentences):
    tagger.model.train()
    chars = tagger.vocab.encode([sentence["text"] for sentence in sentences], LONGEST)
    target = torch.full(chars.shape, -100)  # -100은 채점하지 않는 빈칸
    for row, sentence in zip(target, sentences):
        tags = tags_of(len(sentence["text"]), sentence["spans"])[:LONGEST]
        row[:len(tags)] = torch.tensor(tags)
    loss = nn.functional.cross_entropy(tagger.model(chars).flatten(0, 1), target.flatten(), ignore_index=-100)
    optimizer.zero_grad()
    loss.backward()
    nn.utils.clip_grad_norm_(tagger.model.parameters(), 1.0)
    optimizer.step()
    return loss.item()


# %% 학습 | 바퀴마다 틀을 새로 채워서 같은 문장을 외우기 어렵다. 점검 점수가 10바퀴 동안 오르지 않으면 멈추고 가장 잘했던 때로 되돌린다.
def train(moves, stills, words, seed, epochs=60, count=6000, show=False, old=None):
    """(학습한 모델, 바퀴마다 점검 점수). 점검용은 늘 같은 문장이고 틀이 연습용과 겹치지 않는다."""
    torch.manual_seed(seed)
    rng = random.Random(seed)
    (moves, moves_check), (stills, stills_check) = split(moves, old=old and old["moves"]), split(stills, old=old and old["stills"])
    check = examples(moves_check, stills_check, words, 1000, random.Random(0))
    vocab = Vocab.build([sentence["text"] for sentence in examples(moves, stills, words, count, random.Random(seed))])
    tagger = Tagger(vocab, MoveTagger(len(vocab)))
    tagger.check = check
    optimizer = torch.optim.AdamW(tagger.model.parameters(), lr=0.001)

    history, best_weights = [], None
    for epoch in range(1, epochs + 1):
        sentences = examples(moves, stills, words, count, rng)
        losses = [learn(tagger, optimizer, sentences[at:at + 32]) for at in range(0, count, 32)]
        got = exact(tagger, check)
        if show:
            print(f"{epoch:2}바퀴  틀린 정도 {sum(losses) / len(losses):.4f}  점검 {got}/{len(check)}", flush=True)
        if got > max(history, default=-1):
            best_weights = {name: value.clone() for name, value in tagger.model.state_dict().items()}
        history.append(got)
        if epoch - history.index(max(history)) > 10:
            break
    tagger.model.load_state_dict(best_weights)
    return tagger, history
