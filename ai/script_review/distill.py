"""KoELECTRA(선생님)의 답을 우리 작은 모델(학생)에게 가르친다. 선생님은 배우지 않은 줄에만 답한다.
PYTHONPATH=<transformers 폴더>:. python -m script_review.distill <모델 폴더> <묶음 번호 0~2>
답은 ai/private/teacher/<번호>.json에 숫자로만 적는다. 대본의 글은 적지 않는다."""

import json
import sys
import time
from pathlib import Path

import torch
from torch import nn

FOLDS = 3
BLOCK = 64  # 한 작품 안에서도 나눈다. 작품째로 나누면 노랫말을 못 본 선생님이 노랫말에 답하게 된다
TEMPERATURE = 2  # 답을 부드럽게 펴서 "두 번째로 그럴듯한 답"도 배우게 한다
ANSWERS = Path(__file__).parent.parent / "private" / "teacher"


def folds_of(scripts):
    """64줄씩 잘라 0, 1, 2번 묶음에 차례로 넣는다."""
    folds, block = [], 0
    for lines in scripts:
        folds.append([(block + i // BLOCK) % FOLDS for i in range(len(lines))])
        block += -(-len(lines) // BLOCK)
    return folds


def views(lines, i):
    """앞줄과 뒷줄의 이름이 보일 때와 가렸을 때, 네 가지로 묻는 글. [앞 이름이 보이나][뒤 이름이 보이나]"""
    from script_review.koelectra import with_neighbors
    return [[with_neighbors(lines, i, {i} | ({i - 1} if not before else set()) | ({i + 1} if not after else set()))
             for after in (0, 1)] for before in (0, 1)]


def soft_loss(guess, teacher, target):
    """선생님의 답과 얼마나 다른지. 문제로 낸 줄만 본다."""
    asked = target != -100
    return nn.functional.kl_div((guess[asked] / TEMPERATURE).log_softmax(1), (teacher[asked] / TEMPERATURE).log_softmax(1),
                                reduction="batchmean", log_target=True) * TEMPERATURE ** 2


def attach(scripts, folder=ANSWERS):
    """저장한 답을 줄마다 붙인다. 자료가 그 뒤로 바뀌었으면 멈춘다."""
    told = {}
    for path in sorted(folder.glob("[0-9].json")):
        for work, i, count, logits in json.loads(path.read_text(encoding="utf-8")):
            told[work, i] = (count, logits)
    for work, script in enumerate(scripts):
        for i, line in enumerate(script["lines"]):
            if line["text"]:
                count, line["soft"] = told[work, i]
                if count != len(line["text"]):
                    raise ValueError("선생님이 답한 뒤에 연습 자료가 바뀌었다")
            else:
                line["soft"] = [[[0, 0, 0]] * 2] * 2  # 글이 없는 줄은 문제로 내지 않는다
    return scripts


def main(folder, fold):
    from script_review.data import LABELS
    from script_review.koelectra import teach
    from script_review.report import compare
    from script_review.train import check, steady, without_blanks
    from train_models import training_data
    fold = int(fold)
    learn, val = training_data()
    scripts = [without_blanks(script) for script in learn]
    folds = folds_of(scripts)

    start = time.time()
    teacher = teach(folder, learn, fold + 1, keep=lambda work, i: folds[work][i] != fold)
    print(f"선생님 {fold}: 학습 {time.time() - start:.0f}초, 할미꽃 {steady(check(teacher, val)):.3f}", flush=True)

    # 답 달기. 옆줄에 이름이 없으면 네 질문이 같으므로 한 번만 묻는다
    asked = [(w, i, views(lines, i)) for w, lines in enumerate(scripts) for i, line in enumerate(lines)
             if folds[w][i] == fold and line["text"]]
    texts = sorted({pair for *_, view in asked for row in view for pair in row}, key=lambda pair: len(pair[0]) + len(pair[1]))
    said = {}
    teacher.model.eval()
    with torch.no_grad():
        for at in range(0, len(texts), 64):
            said |= zip(texts[at:at + 64], teacher.scores_of(texts[at:at + 64]).tolist())
    ANSWERS.mkdir(parents=True, exist_ok=True)
    rows = [[w, scripts[w][i]["at"], len(scripts[w][i]["text"]), [[said[pair] for pair in row] for row in view]] for w, i, view in asked]
    (ANSWERS / f"{fold}.json").write_text(json.dumps(rows), encoding="utf-8")

    free = [(scripts[w][i]["label"], said[view[1][1]]) for w, i, view in asked if not scripts[w][i]["name"] and scripts[w][i]["label"] in LABELS]
    sure = torch.tensor([logits for _, logits in free]).softmax(1).max(1)
    right = [LABELS[k] == label for k, (label, _) in zip(sure.indices.tolist(), free)]
    print(f"안 배운 이름 없는 줄 {len(free)}: 맞힘 {sum(right)}, 평균 확신 {sure.values.mean():.3f}, "
          f"확신 0.9 미만 {(sure.values < 0.9).sum()}", flush=True)
    dev = Path(__file__).parent.parent / "private"
    for names in (["s1", "s5"], ["s4"], ["s1", "s4", "s5"]):
        print(f"\n===== {'+'.join(names)}", flush=True)
        compare(*[dev / f"{name}.json" for name in names], models={f"선생님 {fold}": [teacher]})


if __name__ == "__main__":
    from script_review.private import quiet
    sys.exit(quiet(lambda: main(*sys.argv[1:])))
