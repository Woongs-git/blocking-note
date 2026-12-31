"""말 한마디를 읽고 글자마다 이름표(누가, 출발, 도착, 곁, 거리, 빠르기)를 붙이는 모델."""

import torch
from torch import nn

from script_review.model import ends, run

LABELS = ["who", "from", "to", "beside", "far", "pace"]
# O는 이름표 없음, B는 이름표의 첫 글자, I는 이어지는 글자. "두 걸음"은 B I I I다
TAGS = ["O"] + [f"{place}-{label}" for label in LABELS for place in "BI"]


# %% 모델의 구조 | 대본 모델에서 줄 읽는 층을 뺀 모양이다. 줄마다가 아니라 글자마다 답해야 해서, 읽은 것을 하나로 모으지도 않는다.
class MoveTagger(nn.Module):
    def __init__(self, vocab_size, char_dim=32, hidden=64):
        super().__init__()
        self.embed = nn.Embedding(vocab_size, char_dim, padding_idx=0)  # 글자 번호 → 숫자 32개
        self.read_chars = nn.LSTM(char_dim, hidden, batch_first=True, bidirectional=True)  # 앞에서도 뒤에서도 읽는다
        self.dropout = nn.Dropout(0.3)  # 연습할 때 30%를 가려서 통째로 외우지 못하게 한다
        self.answer = nn.Linear(hidden * 2, len(TAGS))  # 읽은 것 → 이름표 13가지의 점수

    def forward(self, chars):  # [문장, 글자]
        read = run(self.read_chars, self.dropout(self.embed(chars)), ends(chars != 0))
        return self.answer(self.dropout(read))


def may_follow(before, after):
    """이어지는 글자(I)는 같은 이름표의 B나 I 뒤에만 온다. before가 None이면 글의 맨 앞."""
    return not after.startswith("I-") or (before is not None and before != "O" and before[2:] == after[2:])


BLOCKED = torch.tensor([[0.0 if may_follow(before, after) else -torch.inf for after in TAGS] for before in TAGS])
FIRST = torch.tensor([0.0 if may_follow(None, after) else -torch.inf for after in TAGS])


# %% 답 고르기 | 글자마다 따로 1등을 고르면 "시작 없는 이어짐"이 나올 수 있다. 순서가 맞는 답들 가운데 전체 확률이 가장 큰 것을 고른다(비터비).
def best_path(chances):  # [글자, 13]
    logs = chances.clamp(min=1e-12).log()
    total, came = logs[0] + FIRST, []
    for log in logs[1:]:
        best, before = (total[:, None] + BLOCKED).max(0)  # 이 이름표로 오는 가장 좋은 길
        came.append(before)
        total = best + log
    path = [int(total.argmax())]
    for before in reversed(came):
        path.append(int(before[path[-1]]))
    return path[::-1]


def tags_of(length, spans):
    tags = [0] * length
    for span in spans:
        for at in range(span["start"], span["end"]):
            tags[at] = TAGS.index(("B-" if at == span["start"] else "I-") + span["label"])
    return tags


def spans_of(tags):
    spans = []
    for at, tag in enumerate(TAGS[i] for i in tags):
        if tag.startswith("B-"):
            spans.append({"label": tag[2:], "start": at, "end": at + 1})
        elif tag.startswith("I-"):
            spans[-1]["end"] = at + 1
    return spans
