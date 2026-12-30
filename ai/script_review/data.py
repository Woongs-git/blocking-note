"""대본 자료를 읽고, 연습용과 시험용으로 나누고, 앱의 규칙에게 답을 묻는다."""

import json
import random
import subprocess
from collections import Counter
from pathlib import Path

LABELS = ["speech", "direction", "cue"]
RULE = Path(__file__).parent.parent / "rule.mjs"


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def split_works(works, seed=1):
    """작품째로 나눈다. 5편 넘게 쓴 작가 중 작품이 가장 적은 한 명은 통째로 시험용이고, 지어낸 장면은 모두 연습용이다."""
    made_up = {work["title"]: "train" for work in works if work.get("madeUp")}
    works = [work for work in works if not work.get("madeUp")]
    counts = Counter(work["author"] for work in works)
    many = [author for author in sorted(counts) if counts[author] > 5]
    held = min(many, key=counts.get, default=None)
    split = made_up | {work["title"]: "test" for work in works if work["author"] == held}

    rest = sorted(work["title"] for work in works if work["author"] != held)
    random.Random(seed).shuffle(rest)
    each = max(1, round(len(rest) * 0.1))
    for i, title in enumerate(rest):
        split[title] = "test" if i < each else "val" if i < each * 2 else "train"
    return split


def hide_names(script, share, seed):
    """이름 있는 대사 가운데 share만큼 골라 줄 번호를 돌려준다."""
    named = [i for i, line in enumerate(script["lines"]) if line["name"] and line["label"] == "speech"]
    return set(random.Random(seed).sample(named, round(len(named) * share)))


def rule_answers(script, hidden=frozenset()):
    """앱의 규칙이 줄마다 낸 답. 가린 줄은 이름을 뗀 글을 보여 준다."""
    lines = [line["text"] if i in hidden else line["raw"] for i, line in enumerate(script["lines"])]
    asked = json.dumps({"lines": lines, "names": script["names"]})
    done = subprocess.run(["node", str(RULE)], input=asked, capture_output=True, text=True, encoding="utf-8")
    if done.returncode:
        raise RuntimeError(done.stderr.strip())  # rule.mjs는 대본의 글을 오류에 적지 않는다
    return json.loads(done.stdout)
