"""맥북에서 말을 읽는 모델을 학습시켜 ai/models/블로킹에 저장한다. uv run python train_moves.py 1"""

import sys
from pathlib import Path

import torch

from moves.data import OLD, load
from moves.train import train

if __name__ == "__main__":
    seed = int(sys.argv[1])
    torch.set_num_threads(2)  # 셋을 함께 돌려도 맥북이 버티게 한다
    tagger, history = train(*load(), seed, show=True, old=OLD)
    folder = Path(__file__).parent / "models" / "블로킹"
    folder.mkdir(parents=True, exist_ok=True)
    tagger.save(folder / f"moves-{seed}.pt")
    size = sum(value.numel() for value in tagger.model.parameters())
    print(f"가장 좋은 점검 {max(history)}/{len(tagger.check)}, 숫자 {size:,}개, {size * 4 / 1e6:.2f}MB")
