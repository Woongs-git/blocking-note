"""모델을 학습시키고, 학습한 모델로 줄마다 답을 낸다."""

import random
from collections import Counter

import torch
from torch import nn

from script_review.data import LABELS
from script_review.distill import soft_loss
from script_review.model import ScriptModel, Vocab
from script_review.score import scores

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"


# %% 대본을 문제로 바꾸기 | 이름이 보이는 줄은 답이 뻔하니 문제로 내지 않는다. 대신 대사의 30%는 이름을 가려서 문제로 낸다.
def pick_hidden(lines, share, rng):
    named = [i for i, line in enumerate(lines) if line["name"] and line["text"] and line["label"] == "speech"]
    return set(rng.sample(named, round(len(named) * share)))


def questions(lines, hidden):
    """문제로 낼 줄의 번호. 이름이 없거나 가렸고, 정답이 있는 줄이다."""
    return [i for i, line in enumerate(lines) if line["label"] in LABELS and (not line["name"] or i in hidden)]


def mentions(text, names):
    """글 속에 배역 이름이 나오나. 띄어쓰기는 무시하고, 한 글자 이름은 다른 말에도 섞여 있어서 뺀다."""
    text = text.replace(" ", "")
    return any(name in text for name in (name.replace(" ", "") for name in names) if len(name) >= 2)


def tensors(lines, hidden, vocab):
    """글자 번호, 신호(이름이 보이나, 앞에 빈 줄이 있었나, 글 속에 배역 이름이 나오나), 정답. 문제가 아닌 줄의 정답은 -100이고, 채점할 때 건너뛴다."""
    signs = [[float(bool(line["name"]) and i not in hidden), float(line["gap"]), float(line["cast"])] for i, line in enumerate(lines)]
    asked = set(questions(lines, hidden))
    target = [LABELS.index(line["label"]) if i in asked else -100 for i, line in enumerate(lines)]
    return vocab.encode([line["text"] for line in lines]), torch.tensor(signs), torch.tensor(target)


def without_blanks(script):
    """빈 줄을 뺀다. 빈 줄이 있었다는 것은 다음 줄의 gap에, 글 속에 배역 이름이 나오는지는 cast에 남긴다."""
    kept, gap = [], True
    for i, line in enumerate(script["lines"]):
        if line["text"] or line["name"]:
            cast = line["cast"] if "cast" in line else mentions(line["text"], script.get("names", []))
            kept.append(line | {"gap": gap, "cast": cast, "at": i})
        gap = not (line["text"] or line["name"])
    return kept


# %% 묶음 만들기 | 대본을 64줄씩 잘라 8조각씩 묶는다. 바퀴마다 자르는 자리와 가리는 줄이 달라져서, 외우기 어렵다.
def batches(scripts, vocab, rng, lines_each=64, scenes_each=8, share=0.3):
    pieces = []
    for lines in scripts:
        hidden = pick_hidden(lines, share, rng)
        soft = soft_of(lines, hidden)
        start = -rng.randrange(lines_each) if len(lines) > lines_each else 0
        for at in range(start, len(lines), lines_each):
            here = range(max(at, 0), min(at + lines_each, len(lines)))
            pieces.append((*tensors([lines[i] for i in here], {i - here.start for i in here if i in hidden}, vocab),
                           None if soft is None else soft[here.start:here.stop]))
    rng.shuffle(pieces)
    for i in range(0, len(pieces), scenes_each):
        yield together(pieces[i:i + scenes_each])


def together(pieces):
    """길이가 다른 조각들을 한 덩어리로 묶는다. 모자란 자리는 빈칸으로 채운다."""
    lines = max(len(target) for _, _, target, _ in pieces)
    length = max(chars.shape[1] for chars, *_ in pieces)
    chars = torch.zeros(len(pieces), lines, length, dtype=torch.long)
    signs = torch.zeros(len(pieces), lines, 3)
    target = torch.full((len(pieces), lines), -100)
    soft = torch.zeros(len(pieces), lines, 3) if pieces[0][3] is not None else None
    for i, (c, s, t, told) in enumerate(pieces):
        chars[i, :c.shape[0], :c.shape[1]] = c
        signs[i, :len(s)] = s
        target[i, :len(t)] = t
        if soft is not None:
            soft[i, :len(told)] = told
    return chars.to(DEVICE), signs.to(DEVICE), target.to(DEVICE), soft if soft is None else soft.to(DEVICE)


def soft_of(lines, hidden):
    """줄마다, 지금 가린 것에 맞는 선생님의 답(distill.py). 앞줄과 뒷줄의 이름이 보이는지에 따라 답이 다르다."""
    if "soft" not in lines[0]:
        return None
    seen = [0] + [int(bool(line["name"]) and i not in hidden) for i, line in enumerate(lines)] + [0]
    return torch.tensor([line["soft"][seen[i]][seen[i + 2]] for i, line in enumerate(lines)], dtype=torch.float)


# %% 학습한 모델 | 줄마다 답과 확신(0~1)을 낸다. 파일로 저장해 맥북으로 가져올 수 있다.
class Reviewer:
    def __init__(self, vocab, model):
        self.vocab, self.model = vocab, model

    def predict(self, script, hidden=frozenset()):
        """줄마다 (답, 확신). 빈 줄은 None."""
        return [chances and surest(chances) for chances in self.chances(script, hidden)]

    @torch.no_grad()
    def chances(self, script, hidden=frozenset()):
        """줄마다 대사, 지문, 음향·조명일 확률. 빈 줄은 None."""
        self.model.eval()
        lines = without_blanks(script)
        chars, signs, _ = tensors(lines, {k for k, line in enumerate(lines) if line["at"] in hidden}, self.vocab)
        sure = self.model(chars[None].to(DEVICE), signs[None].to(DEVICE))[0].softmax(1)
        answers = [None] * len(script["lines"])
        for line, chances in zip(lines, sure.tolist()):
            answers[line["at"]] = chances
        return answers

    def save(self, path):
        torch.save({"chars": self.vocab.chars, "context": self.model.read_lines is not None, "signs": self.model.signs,
                    "hidden": self.model.read_chars.hidden_size,
                    "weights": self.model.state_dict()}, path)

    @classmethod
    def load(cls, path):
        saved = torch.load(path, map_location=DEVICE, weights_only=True)
        vocab = Vocab(saved["chars"])
        model = ScriptModel(len(vocab), saved["context"], signs=saved.get("signs", 2), hidden=saved.get("hidden", 64)).to(DEVICE)
        model.load_state_dict(saved["weights"])
        return cls(vocab, model)


def surest(chances):
    """(답, 확신)"""
    return LABELS[chances.index(max(chances))], max(chances)


class Jury:
    """모델 여럿의 확률을 평균 내어 답을 하나로 정한다."""

    def __init__(self, reviewers):
        self.reviewers = reviewers

    def predict(self, script, hidden=frozenset()):
        votes = zip(*(reviewer.chances(script, hidden) for reviewer in self.reviewers))
        return [None if vote[0] is None else surest([sum(each) / len(vote) for each in zip(*vote)]) for vote in votes]


def check(reviewer, scripts):
    """점검용 대본의 점수. 가리는 줄은 늘 같다."""
    gold, guess = [], []
    for script in scripts:
        hidden = pick_hidden(script["lines"], 0.3, random.Random(1))
        answers = reviewer.predict(script, hidden)
        for i in questions(script["lines"], hidden):
            gold.append(script["lines"][i]["label"])
            guess.append(answers[i][0])
    return scores(gold, guess)


def steady(got):
    """모델을 고를 때 볼 점수. 문제가 10줄이 안 되는 종류는 운에 크게 흔들려서 뺀다."""
    f1s = [got[label]["f1"] for label in LABELS if got[label]["total"] >= 10]
    return sum(f1s) / len(f1s) if f1s else got["macro"]


# %% 학습 | 문제를 풀고, 틀린 만큼 숫자를 조금씩 고친다. 10바퀴는 무조건 연습하고, 그 뒤 점검 점수가 5바퀴 동안 오르지 않으면 멈춰서 가장 잘했던 때로 되돌린다.
def train(train_scripts, val_scripts, context, seed, epochs=30, show=False, signs=2, share=0.3, hidden=64, dropout=0.3):
    torch.manual_seed(seed)
    rng = random.Random(seed)
    scripts = [without_blanks(script) for script in train_scripts]
    vocab = Vocab.build([line["text"] for lines in scripts for line in lines])
    model = ScriptModel(len(vocab), context, signs=signs, hidden=hidden, dropout=dropout).to(DEVICE)
    reviewer = Reviewer(vocab, model)

    # 드문 종류를 틀리면 더 크게 혼낸다. 안 그러면 "전부 대사"라고 답하는 버릇이 든다
    counts = Counter(lines[i]["label"] for lines in scripts for i in questions(lines, pick_hidden(lines, share, random.Random(0))))
    weight = torch.tensor([sum(counts.values()) / (3 * max(counts[label], 1)) for label in LABELS])
    loss_of = nn.CrossEntropyLoss(weight=weight.to(DEVICE), ignore_index=-100)
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.001)

    best, best_weights, waited = -1, None, 0
    for epoch in range(1, epochs + 1):
        model.train()
        losses = []
        for chars, signs, target, soft in batches(scripts, vocab, rng, share=share):
            if (target == -100).all():
                continue
            guess = model(chars, signs)
            loss = loss_of(guess.flatten(0, 1), target.flatten())  # 문제를 풀고 얼마나 틀렸는지 잰다
            if soft is not None:
                loss = (loss + soft_loss(guess, soft, target)) / 2  # 정답과 선생님의 답을 반반씩 본다
            optimizer.zero_grad()
            loss.backward()  # 어느 숫자 때문에 틀렸는지 거꾸로 찾는다
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)  # 한 번에 너무 많이 고치지 않는다
            optimizer.step()  # 숫자를 조금 고친다
            losses.append(loss.item())

        got = check(reviewer, val_scripts)
        if show:
            print(f"{epoch:2}바퀴  틀린 정도 {sum(losses) / len(losses):.3f}  점검 점수 {steady(got):.3f}")
        if epoch < min(10, epochs):
            continue
        waited += 1
        if steady(got) > best:
            best, waited = steady(got), 0
            best_weights = {name: value.detach().clone() for name, value in model.state_dict().items()}
        if waited == 5:
            break
    model.load_state_dict(best_weights)
    return reviewer
