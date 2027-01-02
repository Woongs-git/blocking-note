"""연습용 문장을 만든다. 틀의 빈칸을 채우면서 이름표도 함께 붙인다.

틀: {누:사람}(이/가) {도:곳} {곁:뒤}(으로/로) {:간다}
  {이름표:낱말 묶음}  묶음이 없으면 적힌 글 그대로. 이름표가 비면 글만 넣는다
  (이/가)            앞 글자의 받침을 보고 고른다. 가린 이름 뒤에서는 아무거나"""

import json
import random
import re
from pathlib import Path

LABELS = {"누": "who", "출": "from", "도": "to", "곁": "beside", "거": "far", "빠": "pace"}
PART = re.compile(r"\{([^:{}]*):([^{}]*)\}|\(([^/()]+)/([^/()]+)\)")
OLD = {"moves": 364, "stills": 163}  # 0.4의 틀 수. 그 뒤에 더한 틀은 파일의 끝에 적는다
FOLDER = Path(__file__).parent.parent / "data" / "moves"


def parse(template):
    """[(종류, …)]. 글은 ("글", 글), 빈칸은 ("칸", 이름표 | None, 묶음), 조사는 ("조사", 받침 있을 때, 없을 때)."""
    parts, at = [], 0
    for found in PART.finditer(template):
        parts.append(("글", template[at:found.start()]))
        at = found.end()
        label, group, closed, opened = found.groups()
        if closed:
            parts.append(("조사", closed, opened))
        elif label and label not in LABELS:
            raise ValueError(f"모르는 이름표: {label}")
        else:
            parts.append(("칸", LABELS.get(label), group))
    parts.append(("글", template[at:]))
    return [part for part in parts if part != ("글", "")]


def particle(before, closed, opened, rng):
    if not "가" <= before <= "힣":
        return rng.choice([closed, opened])  # 가린 이름은 받침을 모른다
    final = (ord(before) - ord("가")) % 28
    if closed.startswith("으") and final == 8:  # ㄹ 받침: 거실로
        return opened
    return closed if final else opened


def fill(template, words, rng, messy=0.1):
    """{"text", "spans"}. messy의 확률로 조사를 하나 빼고, 또 그 확률로 띄어쓰기를 하나 뺀다."""
    parts = parse(template)
    particles = [i for i, part in enumerate(parts) if part[0] == "조사"]
    lost = rng.choice(particles) if particles and rng.random() < messy else None
    text, spans = "", []
    for i, (kind, *rest) in enumerate(parts):
        if kind == "글":
            text += rest[0]
        elif kind == "조사":
            text += "" if i == lost else particle(text[-1], *rest, rng)
        else:
            label, group = rest
            word = rng.choices(list(words[group]), list(words[group].values()))[0] if group in words else group
            if label:
                spans.append({"label": label, "start": len(text), "end": len(text) + len(word)})
            text += word
    # 이름표 안의 띄어쓰기("두 걸음")도 빠질 수 있다
    spaces = [i for i, letter in enumerate(text) if letter == " "]
    if spaces and rng.random() < messy:
        gone = rng.choice(spaces)
        text = text[:gone] + text[gone + 1:]
        spans = [span | {"start": span["start"] - (span["start"] > gone), "end": span["end"] - (span["end"] > gone)} for span in spans]
    return {"text": text, "spans": spans}


def examples(moves, stills, words, count, rng):
    """문장 count개. 셋 가운데 하나쯤은 이동이 아닌 말이다."""
    return [fill(rng.choice(stills if rng.random() < 1 / 3 else moves), words, rng) for _ in range(count)]


def split(templates, seed=1, old=None):
    """(연습용, 점검용). 문장이 아니라 틀째로 10%를 뗀다. 같은 틀이 양쪽에 있으면 점수가 부풀려진다.
    old: 지난 버전의 틀 수. 앞의 old개는 지난번과 똑같이 나누고, 더한 틀은 다섯에 하나를 뗀다. 지난 모델이 연습한 틀이 점검용에 섞이지 않는다."""
    old = len(templates) if old is None else old
    picked = set(random.Random(seed).sample(range(old), old // 10)) | set(range(old + 4, len(templates), 5))
    return [t for i, t in enumerate(templates) if i not in picked], [t for i, t in enumerate(templates) if i in picked]


def load():
    """(이동인 틀, 이동이 아닌 틀, 낱말 묶음)"""
    def lines(name):
        found = (FOLDER / name).read_text(encoding="utf-8").splitlines()
        return [line.strip() for line in found if line.strip() and not line.startswith("#")]
    return lines("templates.txt"), lines("stills.txt"), json.loads((FOLDER / "fill.json").read_text(encoding="utf-8"))
