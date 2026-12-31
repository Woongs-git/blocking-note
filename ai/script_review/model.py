"""대본의 줄을 읽고 대사, 지문, 음향·조명 가운데 하나를 고르는 모델."""

from collections import Counter

import torch
from torch import nn
from torch.nn.utils.rnn import pack_padded_sequence, pad_packed_sequence


# %% 글자를 번호로 바꾸기 | 컴퓨터는 글자를 못 읽으니 글자마다 번호를 준다. 0은 빈칸 채우기, 1은 처음 보는 글자다.
class Vocab:
    def __init__(self, chars):
        self.chars = chars
        self.number = {char: i + 2 for i, char in enumerate(chars)}

    @classmethod
    def build(cls, texts, min_count=2):
        counts = Counter("".join(texts))
        return cls("".join(sorted(char for char, count in counts.items() if count >= min_count)))

    def __len__(self):
        return len(self.chars) + 2

    def encode(self, texts, max_chars=120):
        rows = [[self.number.get(char, 1) for char in text[:max_chars]] for text in texts]
        longest = max([1, *map(len, rows)])
        return torch.tensor([row + [0] * (longest - len(row)) for row in rows])


# %% 모델의 구조 | context=True면 앞뒤 줄 모델, False면 한 줄 모델이다. 둘의 차이는 줄 BiLSTM 하나뿐이다.
class ScriptModel(nn.Module):
    def __init__(self, vocab_size, context, char_dim=64, hidden=64, signs=2, dropout=0.3):
        super().__init__()
        self.signs = signs  # 7차만 셋(배역 이름까지)이다. 4차보다 낫지 않아서 평소에는 둘
        self.embed = nn.Embedding(vocab_size, char_dim, padding_idx=0)
        self.read_chars = nn.LSTM(char_dim, hidden, batch_first=True, bidirectional=True)
        self.dropout = nn.Dropout(dropout)
        line_size = hidden * 2 + signs  # 양쪽에서 읽은 것 + 신호
        self.read_lines = nn.LSTM(line_size, hidden, batch_first=True, bidirectional=True) if context else None
        self.answer = nn.Linear(hidden * 2 if context else line_size, 3)

    def forward(self, chars, signs):  # chars: [장면, 줄, 글자], signs: [장면, 줄, 신호]
        signs = signs[:, :, :self.signs]  # 옛 모델에게는 아는 신호만 준다
        scenes, lines, length = chars.shape

        # 1. 글자 읽기: 한 줄씩 따로, 양쪽에서 읽는다
        flat = chars.reshape(-1, length)
        read = run(self.read_chars, self.dropout(self.embed(flat)), ends(flat != 0))

        # 2. 최댓값 모으기: 채운 빈칸은 가리고, 가장 눈에 띄는 특징만 남긴다
        blank = torch.arange(length, device=chars.device) >= ends(flat != 0)[:, None]
        meaning = read.masked_fill(blank[:, :, None], -torch.inf).amax(1).reshape(scenes, lines, -1)

        # 3. 신호 붙이기: 이름이 적힌 줄인지, 앞에 빈 줄이 있었는지, 글 속에 배역 이름이 나오는지
        x = self.dropout(torch.cat([meaning, signs], dim=2))

        # 4. 줄 읽기: 앞줄과 뒷줄을 함께 읽는다
        if self.read_lines:
            x = self.dropout(run(self.read_lines, x, ends((chars != 0).any(2) | (signs > 0).any(2))))

        # 5. 고르기: 대사, 지문, 음향·조명의 점수
        return self.answer(x)


def ends(filled):
    """줄마다 마지막으로 채워진 칸이 몇 번째인지. 모두 비었으면 1."""
    places = torch.arange(1, filled.shape[1] + 1, device=filled.device)
    return (filled * places).amax(1).clamp(min=1)


def run(lstm, x, lengths):
    """채워 넣은 빈칸은 건너뛰고 LSTM으로 읽는다."""
    packed = pack_padded_sequence(x, lengths.cpu(), batch_first=True, enforce_sorted=False)
    return pad_packed_sequence(lstm(packed)[0], batch_first=True, total_length=x.shape[1])[0]
