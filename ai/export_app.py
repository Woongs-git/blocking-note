"""학습한 모델을 앱(브라우저)이 읽을 수 있게 내보낸다.
uv run python export_app.py            리딩 1.0(0.3, 0.4, 0.5의 9개 투표) → public/ai (GitHub에 올리지 않는다)
uv run python export_app.py example    학습하지 않은 작은 모델과 파이썬의 답 → 앱의 테스트 자료"""

import json
import sys
from array import array
from pathlib import Path

import torch

from script_review.model import ScriptModel, Vocab
from script_review.train import Reviewer

APP = Path(__file__).parent.parent
BEST = ["0.3", "0.4", "0.5"]  # 이 셋의 투표가 리딩 1.0이다


def numbers(model):
    """모델의 숫자를 앱이 읽는 차례대로. 치우침(bias) 두 벌은 늘 더해서 쓰니 미리 더한다."""
    w = model.state_dict()
    found = [w["embed.weight"]]
    for lstm in ("read_chars", "read_lines"):
        for way in ("", "_reverse"):
            found += [w[f"{lstm}.weight_ih_l0{way}"], w[f"{lstm}.weight_hh_l0{way}"],
                      w[f"{lstm}.bias_ih_l0{way}"] + w[f"{lstm}.bias_hh_l0{way}"]]
    return torch.cat([part.flatten() for part in found + [w["answer.weight"], w["answer.bias"]]])


def packed(reviewers):
    """(모양을 적은 글, 숫자)"""
    shapes = []
    for reviewer in reviewers:
        model = reviewer.model
        assert model.read_lines is not None and model.signs == 2, "앞뒤 줄 모델, 신호 둘만 내보낸다"
        shapes.append({"chars": reviewer.vocab.chars, "charDim": model.embed.embedding_dim, "hidden": model.read_chars.hidden_size})
    return {"models": shapes}, array("f", torch.cat([numbers(reviewer.model) for reviewer in reviewers]).tolist())


def example():
    """지어낸 글과, 학습하지 않은 모델의 답."""
    torch.manual_seed(1)
    texts = [("민수", "우산 있어?"), (None, "그럼 뛰자"), None, ("지영", ""), (None, "멀리서 천둥소리. 𝄞"), (None, "비가 온다 " * 30)]
    lines = [{"text": line[1], "name": line[0], "label": None} if line else {"text": "", "name": None, "label": None} for line in texts]
    vocab = Vocab("".join(sorted(set("우산 있어?그럼 뛰자멀리서 천둥소리.비가 온다"))))
    reviewers = [Reviewer(vocab, ScriptModel(len(vocab), True, char_dim=4, hidden=3)) for _ in range(2)]
    header, values = packed(reviewers)
    scripts = [lines, lines[1:2]]
    return header | {"numbers": values.tolist(), "scripts": [
        {"lines": [{"text": line["text"], "name": line["name"]} for line in script],
         "chances": [reviewer.chances({"lines": script, "names": []}) for reviewer in reviewers]} for script in scripts]}


def main(args):
    if args == ["example"]:
        path = APP / "src/model/tests/lineModel.example.json"
        path.write_text(json.dumps(example(), ensure_ascii=False), encoding="utf-8")
        return print(path.name)
    paths = [path for name in BEST for path in sorted((APP / "ai/models/리딩" / name).glob("context-*.pt"))]
    assert len(paths) == 9, f"모델이 9개여야 하는데 {len(paths)}개"
    header, values = packed([Reviewer.load(path) for path in paths])
    folder = APP / "public/ai"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "review.json").write_text(json.dumps(header, ensure_ascii=False), encoding="utf-8")
    (folder / "review.bin").write_bytes(values.tobytes())
    print(f"모델 {len(paths)}개, 숫자 {len(values):,}개, {len(values) * 4 / 1e6:.1f}MB")


if __name__ == "__main__":
    main(sys.argv[1:])
