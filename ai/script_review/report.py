"""채점 결과를 숫자로만 낸다.
python -m script_review.report rule <파일.json>
python -m script_review.report compare <파일.json> ...   규칙과 ai/models에 갓 학습한 모델(없으면 4차)을 견준다"""

import re
import sys
from pathlib import Path

from script_review.data import LABELS, hide_names, load, rule_answers
from script_review.private import quiet
from script_review.score import bad_merges, review, scores
from script_review.train import Reviewer

KOREAN = {"speech": "대사", "direction": "지문", "cue": "음향·조명"}


def line_of(title, got):
    """종류마다 "맞힌 수/문제 수 (F1)"."""
    parts = [f"{KOREAN[label]} {got[label]['right']}/{got[label]['total']}"
             + (f" (F1 {got[label]['f1']:.2f})" if got[label]["total"] else " (문제 없음)") for label in LABELS]
    macro = "없음" if got["macro"] is None else f"{got['macro']:.2f}"
    return f"{title}: {', '.join(parts)}, 평균 F1 {macro}"


def rule(path):
    script = load(path)
    lines = script["lines"]
    answers = rule_answers(script)
    free = [i for i, line in enumerate(lines) if not line["name"] and line["label"] in LABELS]
    print(line_of("이름 없는 줄", scores([lines[i]["label"] for i in free], [answers[i]["kind"] for i in free])))
    print(f"틀린 줄 {sum(lines[i]['label'] != answers[i]['kind'] for i in free)}/{len(free)}, "
          f"잘못 묶은 덩어리 {bad_merges([line['label'] for line in lines], [a['row'] for a in answers])}")

    hidden = sorted(hide_names(script, 0.3, seed=1))
    answers = rule_answers(script, set(hidden))
    print(line_of("이름을 가린 줄", scores([lines[i]["label"] for i in hidden], [answers[i]["kind"] for i in hidden])))


def reviewers():
    models = Path(__file__).parent.parent / "models"
    models = models if any(models.glob("*.pt")) else models / "4차"
    return {name: [Reviewer.load(path) for path in sorted(models.glob(f"{kind}-*.pt"))]
            for name, kind in [("한 줄 모델", "single"), ("앞뒤 줄 모델", "context")]}


def compare(*paths, models=None):
    """여러 편을 주면 줄을 모두 모아서 센다."""
    scripts = [load(path) for path in paths]
    for script in scripts:
        for line in script["lines"]:
            line["text"] = re.sub(" {2,}", " ", line["text"])  # 앱도 두 칸 띄어쓰기를 줄여서 읽는다
    models = models or reviewers()
    free = [{i for i, line in enumerate(s["lines"]) if not line["name"] and line["label"] in LABELS} for s in scripts]
    hidden = [hide_names(s, 0.3, seed=1) for s in scripts]
    nothing = [frozenset()] * len(scripts)

    for title, asked, masks in [("이름 없는 줄", free, nothing), ("이름을 가린 줄", hidden, hidden)]:
        def gather(answer):
            return [got[i] for s, a, m in zip(scripts, asked, masks) for got in [answer(s, m)] for i in sorted(a)]

        gold = gather(lambda s, m: [line["label"] for line in s["lines"]])
        by_rule = gather(lambda s, m: [answer["kind"] for answer in rule_answers(s, m)])
        print(f"\n[{title}] {len(gold)}줄")
        print(line_of("규칙", scores(gold, by_rule)))
        for name, group in models.items():
            for n, reviewer in enumerate(group, 1):
                said = gather(reviewer.predict)
                guess = [label for label, _ in said]
                print(line_of(f"{name} {n}", scores(gold, guess)))
                extra = sum(g != "cue" and p == "cue" for g, p in zip(gold, guess))
                print(f"   틀린 줄 {sum(g != p for g, p in zip(gold, guess))}, 음향·조명이라고 잘못 말한 줄 {extra}")
                for sure in (0.5, 0.7, 0.9):
                    flagged = [p != r and c >= sure for (p, c), r in zip(said, by_rule)]
                    got = review(gold, by_rule, guess, flagged)
                    print(f"   확신 {sure} 이상만 짚으면: 짚음 {got['flags']}, 규칙의 실수 {got['caught']}/{got['mistakes']}, "
                          f"고침 {got['fixed']}, 망침 {got['broken']}")


def main(args):
    command, *paths = args
    return quiet(lambda: {"rule": rule, "compare": compare}[command](*paths))


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
