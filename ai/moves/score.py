"""규칙과 모델을 같은 시험지로 채점한다. uv run python -m moves.score [시험지.json, 없으면 said-2.json]"""

import json
import re
import subprocess
import sys
from pathlib import Path

from moves.data import LABELS

HERE = Path(__file__).parent
NOW = "0.4"  # 채점하는 블로킹의 버전
SURE = 0.7  # 투표의 확신이 이보다 낮으면 길을 보이지 않는다. 시험지를 열기 전에 점검용으로 정했다


def moving(spans):
    return any(span["label"] in ("to", "far") for span in spans)


def score(gold, guess):
    """통째로 맞힌 수, 틀린 길을 보인 수, 이름표마다 F1."""
    f1 = {}
    for label in LABELS.values():
        want, got = ([{(i, s["start"], s["end"]) for i, spans in enumerate(all_) for s in spans if s["label"] == label} for all_ in (gold, guess)])
        f1[label] = 2 * len(want & got) / (len(want) + len(got)) if want or got else None
    return {"exact": sum(a == b for a, b in zip(gold, guess)), "total": len(gold), "f1": f1,
            "wrong_path": sum(moving(b) and a != b for a, b in zip(gold, guess))}


def marked(line):
    """"{누:민수}가 {도:문}으로" → (글, 이름표들)."""
    text, spans, at = "", [], 0
    for found in re.finditer(r"\{(.):([^}]+)\}", line):
        text += line[at:found.start()]
        spans.append({"label": LABELS[found[1]], "start": len(text), "end": len(text) + len(found[2])})
        text, at = text + found[2], found.end()
    return text + line[at:], spans


def node(name, data):
    done = subprocess.run(["node", HERE / f"{name}.mjs"], input=json.dumps(data), capture_output=True, text=True, check=True)
    return json.loads(done.stdout)


def sheet(path):
    """시험지 → (이름을 가린 글들, 정답들)."""
    paper = json.loads(Path(path).read_text())
    names = {key: paper[key] for key in ("people", "groups", "pieces")}
    pairs = [marked(line) for line in paper["sentences"]]
    hidden = node("hide", {**names, "texts": [text for text, _ in pairs]})
    return [found["text"] for found in hidden], [moved(spans, found["names"]) for (_, spans), found in zip(pairs, hidden)]


def moved(spans, names):
    """원래 글의 자리를 이름을 가린 글의 자리로 옮긴다. 이름은 한 글자로 줄어든다."""
    def place(at):
        cut = 0
        for name in names:  # name["at"]은 가린 글의 자리라, 앞에서 줄어든 만큼 더하면 원래 자리다
            if at <= name["at"] + cut:
                break
            cut += len(name["name"]) - 1
        return at - cut
    return [{**span, "start": place(span["start"]), "end": place(span["end"])} for span in spans]


def answers(texts):
    """읽은 것마다 [(이름표들, 확신)]."""
    from moves.train import Tagger, read
    each = [Tagger.load(path).chances(texts) for path in sorted((HERE.parent / "models" / "블로킹" / NOW).glob("moves-*.pt"))]
    found = {"규칙": [([{key: span[key] for key in ("label", "start", "end")} for span in spans], 1) for spans in node("rule", texts)]}
    found |= {f"모델 {i}": [read(chance) for chance in chances] for i, chances in enumerate(each, 1)}
    return found | {"투표": [read(sum(chances) / len(chances)) for chances in zip(*each)]}


if __name__ == "__main__":
    texts, gold = sheet(HERE.parent / "private" / "moves" / (sys.argv[1] if len(sys.argv) > 1 else "said-2.json"))
    for name, found in answers(texts).items():
        for title, guess in [(name, [spans for spans, _ in found])] + ([(f"{name}, 확신 {SURE} 이상", [spans if sure >= SURE else [] for spans, sure in found])] if name == "투표" else []):
            got = score(gold, guess)
            print(f"{title}: 통째로 {got['exact']}/{got['total']}, 틀린 길 {got['wrong_path']},", ", ".join(f"{label} {value:.2f}" for label, value in got["f1"].items() if value is not None))
