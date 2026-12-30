"""공개 모델 KoELECTRA(Apache 2.0)를 같은 자료로 더 가르쳐 견준다. 모델 파일은 저장하지 않는다.
PYTHONPATH=<transformers 폴더> python -m script_review.koelectra <모델 폴더> <씨앗 개수> <파일.json> ..."""

import json
import random
import sys
import time
from collections import Counter
from pathlib import Path

import torch
from torch import nn

from script_review.data import LABELS
from script_review.private import quiet
from script_review.train import check, pick_hidden, questions, steady, without_blanks

DEVICE = "mps" if torch.backends.mps.is_available() else "cpu"


def with_neighbors(lines, i, hidden):
    """(검토할 줄, 앞줄 / 뒷줄). 이름은 보이는지만 알려 주고 진짜 이름은 넣지 않는다."""
    def show(k):
        if not 0 <= k < len(lines):
            return ""
        return ("[이름] " if lines[k]["name"] and k not in hidden else "") + lines[k]["text"]

    return ("[빈줄] " if lines[i]["gap"] else "") + lines[i]["text"], f"{show(i - 1)} / {show(i + 1)}"


class KoElectraReviewer:
    def __init__(self, folder):
        from transformers import AutoModelForSequenceClassification, AutoTokenizer
        self.tokenizer = AutoTokenizer.from_pretrained(folder, local_files_only=True)
        self.model = AutoModelForSequenceClassification.from_pretrained(folder, num_labels=3, local_files_only=True).to(DEVICE)

    def scores_of(self, pairs):
        first, second = zip(*pairs)
        read = self.tokenizer(list(first), list(second), truncation=True, max_length=128, padding=True, return_tensors="pt")
        return self.model(**read.to(DEVICE)).logits

    @torch.no_grad()
    def predict(self, script, hidden=frozenset()):
        """줄마다 (답, 확신). 이름이 보이는 줄과 빈 줄은 문제가 아니라서 None."""
        self.model.eval()
        lines = without_blanks(script)
        masked = {k for k, line in enumerate(lines) if line["at"] in hidden}
        asked = [k for k, line in enumerate(lines) if not line["name"] or k in masked]
        answers = [None] * len(script["lines"])
        for at in range(0, len(asked), 64):
            part = asked[at:at + 64]
            sure, label = self.scores_of([with_neighbors(lines, k, masked) for k in part]).softmax(1).max(1)
            for k, c, n in zip(part, sure.tolist(), label.tolist()):
                answers[lines[k]["at"]] = (LABELS[n], c)
        return answers


def teach(folder, train_scripts, seed, epochs=3, limit=None, keep=lambda work, i: True):
    """바퀴마다 가릴 줄을 새로 고르고, 드문 종류에 무게를 더 주는 것은 우리 모델과 같다. keep은 배울 줄을 고른다."""
    torch.manual_seed(seed)
    rng = random.Random(seed)
    reviewer = KoElectraReviewer(folder)
    scripts = [without_blanks(script) for script in train_scripts]
    optimizer = torch.optim.AdamW(reviewer.model.parameters(), lr=0.00002)
    for _ in range(epochs):
        asked = []
        for work, lines in enumerate(scripts):
            hidden = pick_hidden(lines, 0.3, rng)
            asked += [(with_neighbors(lines, i, hidden), LABELS.index(lines[i]["label"])) for i in questions(lines, hidden) if keep(work, i)]
        counts = Counter(label for _, label in asked)
        weight = torch.tensor([len(asked) / (3 * counts[label]) for label in range(3)], device=DEVICE)
        rng.shuffle(asked)
        reviewer.model.train()
        for at in range(0, len(asked[:limit]), 16):
            pairs, labels = zip(*asked[at:at + 16])
            loss = nn.functional.cross_entropy(reviewer.scores_of(pairs), torch.tensor(labels, device=DEVICE), weight=weight)
            optimizer.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(reviewer.model.parameters(), 1.0)
            optimizer.step()
    return reviewer


def main(folder, seeds, *paths):
    from kaggle_files import safe_data
    from script_review.report import compare
    data = Path(__file__).parent.parent / "data"
    works = [json.loads(path.read_text(encoding="utf-8")) for path in sorted((data / "works").glob("*.json"))]
    works = safe_data(works, json.loads((data / "split.json").read_text(encoding="utf-8")))
    learn, val = [[work for work in works if work["split"] == split] for split in ("train", "val")]
    group = []
    for seed in range(1, int(seeds) + 1):
        start = time.time()
        group.append(teach(folder, learn, seed))
        print(f"KoELECTRA {seed}: 학습 {time.time() - start:.0f}초, 할미꽃 {steady(check(group[-1], val)):.3f}", flush=True)
    compare(*paths, models={"KoELECTRA": group})


if __name__ == "__main__":
    sys.exit(quiet(lambda: main(*sys.argv[1:])))
