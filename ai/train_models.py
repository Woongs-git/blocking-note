"""맥북에서 모델을 학습시켜 ai/models/리딩에 저장한다. uv run python train_models.py context 1 [teacher | more_check | cast | hide50 | hidden128 | drop20]
to=0.10처럼 적으면 ai/models/리딩/0.10에 저장한다."""

import json
import random
import sys
from pathlib import Path

import torch

from kaggle_files import safe_data
from script_review.distill import attach
from script_review.train import train

HERE = Path(__file__).parent


def hold_out(old, modern):
    """언제 멈출지 볼 점검용을 떼어 낸다. 요즘 대본은 끝 5분의 1, 지어낸 장면은 6분의 1. (연습용, 점검용)"""
    scenes = sorted(work["title"] for work in old if work["title"].startswith("지어낸 장면"))
    picked = set(random.Random(1).sample(scenes, len(scenes) // 6))
    cut = [(work, len(work["lines"]) * 4 // 5) for work in modern]
    return ([work for work in old if work["title"] not in picked] + [work | {"lines": work["lines"][:at]} for work, at in cut],
            [work for work in old if work["title"] in picked] + [work | {"lines": work["lines"][at:]} for work, at in cut])


def training_data(more_check=False):
    """(연습용, 점검용). more_check면 점검용을 늘린다(6차). 4차보다 낫지 않아서 평소에는 끈다."""
    works = [json.loads(path.read_text(encoding="utf-8")) for path in sorted((HERE / "data" / "works").glob("*.json"))]
    data = safe_data(works, json.loads((HERE / "data" / "split.json").read_text(encoding="utf-8")))
    learn, check = [[work for work in data if work["split"] == split] for split in ("train", "val")]
    # 사용자가 연습용으로 준 요즘 대본. safe_data를 거치지 않으므로 Kaggle 파일에는 들어가지 않는다
    modern = [json.loads(path.read_text(encoding="utf-8")) for path in sorted((HERE / "private" / "train").glob("*.json"))]
    if more_check:
        learn, more = hold_out(learn, modern)
        return learn, check + more
    return learn + modern, check


if __name__ == "__main__":
    kind, seed = sys.argv[1], int(sys.argv[2])
    torch.set_num_threads(4)  # 두 개를 함께 돌려도 맥북이 버티게
    learn, check = training_data("more_check" in sys.argv)
    if "teacher" in sys.argv:
        attach(learn)
    reviewer = train(learn, check, {"context": True, "single": False}[kind], seed, show=True, signs=3 if "cast" in sys.argv else 2,
                     share=0.5 if "hide50" in sys.argv else 0.3,
                     hidden=128 if "hidden128" in sys.argv else 64, dropout=0.2 if "drop20" in sys.argv else 0.3)
    folder = HERE / "models" / "리딩" / next((word[3:] for word in sys.argv if word.startswith("to=")), "")
    folder.mkdir(parents=True, exist_ok=True)
    reviewer.save(folder / f"{kind}-{seed}.pt")
