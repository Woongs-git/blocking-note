"""Kaggle에 올릴 두 파일을 만든다. uv run python kaggle_files.py → ai/data/kaggle/
요즘 대본(ai/private)은 읽지 않는다. 옛 희곡도 연습용과 점검용만 담고, 시험용은 맥북에 남긴다."""

import inspect
import json
from pathlib import Path

from script_review import score
from script_review.train import mentions

HERE = Path(__file__).parent

START = '''import json
import random
from collections import Counter
from pathlib import Path

import torch
from torch import nn
from torch.nn.utils.rnn import pack_padded_sequence, pad_packed_sequence

LABELS = ["speech", "direction", "cue"]  # 대사, 지문, 음향·조명
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

found = [*Path("/kaggle/input").rglob("script-lines.json"), Path("script-lines.json")]
works = json.loads(found[0].read_text(encoding="utf-8"))
train_scripts = [work for work in works if work["split"] == "train"]
val_scripts = [work for work in works if work["split"] == "val"]
print("쓰는 장치:", DEVICE, "/ 연습", len(train_scripts), "편 / 점검", len(val_scripts), "편")
for name, scripts in [("연습", train_scripts), ("점검", val_scripts)]:
    print(name, Counter(line["label"] for work in scripts for line in work["lines"] if line["label"] in LABELS))'''

SIZES = '''vocab = Vocab.build([line["text"] for work in train_scripts for line in work["lines"]])
for name, context in [("한 줄 모델", False), ("앞뒤 줄 모델", True)]:
    model = ScriptModel(len(vocab), context)
    print(name, f"숫자 {sum(p.numel() for p in model.parameters()):,}개")
print(model)'''

RUN = '''results = []
for name, context in [("single", False), ("context", True)]:
    for seed in [1, 2, 3]:
        print(f"\\n== {name} {seed}")
        reviewer = train(train_scripts, val_scripts, context, seed, show=True)
        reviewer.save(f"{name}-{seed}.pt")
        results.append((name, seed, check(reviewer, val_scripts)))'''

TABLE = '''for name, seed, got in results:
    each = "  ".join(f"{label} {got[label]['right']}/{got[label]['total']}" for label in LABELS)
    print(f"{name:8} {seed}  평균 F1 {got['macro']:.3f}  {each}")'''

TRY = '''# 이름이 없는 줄은 name을 False로 둔다. 글을 바꿔 가며 앞뒤 줄에 따라 답이 달라지는지 보자
scene = [("오늘 많이 춥다.", True), ("민수, 창가로 간다.", False), ("멀리서 기차 소리.", False), ("너도 들었어?", True)]
lines = [{"text": text, "name": name, "label": None} for text, name in scene]
for (text, _), (label, sure) in zip(scene, reviewer.predict({"lines": lines})):
    print(f"{label:9} {sure:.2f}  {text}")'''


def safe_data(works, split):
    """split에 연습용(train)이나 점검용(val)으로 적힌 작품만. 이름은 있는지 없는지와, 글 속에 배역 이름이 나오는지만 남긴다."""
    return [{"title": work["title"], "split": split[work["title"]],
             "lines": [{"text": line["text"], "name": bool(line["name"]), "label": line["label"], "cast": mentions(line["text"], work["names"])} for line in work["lines"]]}
            for work in works if split.get(work["title"]) in ("train", "val")]


def parts(file):
    """파일을 "# %% 제목 | 설명" 표시마다 잘라 설명 칸과 코드 칸으로 만든다. 첫 표시 앞(import)은 뺀다."""
    for part in (HERE / "script_review" / file).read_text(encoding="utf-8").split("# %% ")[1:]:
        head, code = part.split("\n", 1)
        title, about = head.split(" | ")
        yield from [text(f"## {title}\n{about}"), code_cell(code)]


def text(source):
    return {"cell_type": "markdown", "metadata": {}, "source": source.splitlines(keepends=True)}


def code_cell(source):
    return {"cell_type": "code", "metadata": {}, "execution_count": None, "outputs": [], "source": source.strip().splitlines(keepends=True)}


def notebook():
    cells = [
        text("# 대본의 줄 나누기 모델\n줄마다 대사, 지문, 음향·조명 가운데 하나를 고른다. 위에서부터 차례로 실행한다."),
        text("## 준비\n도구를 부르고 자료를 읽는다."), code_cell(START),
        *parts("model.py"),
        text("## 모델의 크기\n숫자(파라미터)가 몇 개인지 본다."), code_cell(SIZES),
        text("## 채점\nF1은 빠뜨린 것과 헛짚은 것을 함께 보는 점수다. 1이 만점이다."), code_cell(inspect.getsource(score.scores)),
        *parts("train.py"),
        text("## 돌리기\n두 모델을 시작값을 바꿔 세 번씩 학습시킨다. 모델 파일 6개가 Output에 생긴다."), code_cell(RUN),
        text("## 결과\n점검용에는 음향·조명이 2줄뿐이라, 한 줄만 달라져도 평균이 크게 흔들린다. 맞힌 개수를 함께 본다."), code_cell(TABLE),
        text("## 직접 써 보기"), code_cell(TRY),
    ]
    about = {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}, "language_info": {"name": "python"}}
    return json.dumps({"cells": cells, "metadata": about, "nbformat": 4, "nbformat_minor": 4}, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    works = [json.loads(path.read_text(encoding="utf-8")) for path in sorted((HERE / "data" / "works").glob("*.json"))]
    data = safe_data(works, json.loads((HERE / "data" / "split.json").read_text(encoding="utf-8")))
    out = HERE / "data" / "kaggle"
    out.mkdir(exist_ok=True)
    (out / "script-lines.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    (out / "script-review.ipynb").write_text(notebook(), encoding="utf-8")
    print("담은 작품", len(data), "편:", ", ".join(work["title"] for work in data if not work["title"].startswith("지어낸")))
