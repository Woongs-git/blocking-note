"""정답과 답을 견주어 점수를 낸다."""

from collections import defaultdict

from script_review.data import LABELS


def scores(gold, pred):
    """종류마다 F1과 맞힌 수, 셋의 평균(macro). 정답이 세 종류가 아닌 줄은 뺀다."""
    pairs = [(g, p) for g, p in zip(gold, pred, strict=True) if g in LABELS]
    got = {}
    for label in LABELS:
        right = sum(g == p == label for g, p in pairs)
        total = sum(g == label for g, _ in pairs)
        said = sum(p == label for _, p in pairs)
        got[label] = {"f1": 2 * right / (total + said) if total else None, "right": right, "total": total}
    f1s = [got[label]["f1"] for label in LABELS if got[label]["total"]]
    return got | {"macro": sum(f1s) / len(f1s) if f1s else None}


def review(gold, rule, ai, flagged):
    """AI가 짚은 줄을 센다. fixed는 AI의 답으로 바꾸면 고쳐지는 줄, broken은 맞던 것이 틀리게 되는 줄."""
    lines = [line for line in zip(gold, rule, ai, flagged, strict=True) if line[0] in LABELS]
    marked = [(g, r, a) for g, r, a, f in lines if f]
    caught = sum(r != g for g, r, _ in marked)
    return {
        "mistakes": sum(r != g for g, r, _, _ in lines),
        "caught": caught,
        "flags": len(marked),
        "true_flags": caught,
        "fixed": sum(r != g and a == g for g, r, a in marked),
        "broken": sum(r == g and a != g for g, r, a in marked),
    }


def bad_merges(gold, rows):
    """규칙이 한 덩어리로 묶었는데 정답이 두 종류 넘게 든 덩어리의 수."""
    kinds = defaultdict(set)
    for g, row in zip(gold, rows, strict=True):
        if g in LABELS and row is not None:
            kinds[row].add(g)
    return sum(len(found) > 1 for found in kinds.values())
