import json

from script_review import report
from script_review.private import quiet
from script_review.report import main


def save(folder, lines):
    """lines: (이름, 글) 또는 (None, 글, 정답)"""
    made = [{"raw": f"{name}: {text}" if name else text, "text": text, "name": name, "label": label[0] if label else "speech"}
            for name, text, *label in lines]
    path = folder / "script.json"
    path.write_text(json.dumps({"title": "비밀 제목", "names": ["민수", "지영"], "lines": made}), encoding="utf-8")
    return path


def test_오류가_나도_대본의_글은_나오지_않는다(capsys):
    def boom():
        raise ValueError("민수: 비밀 대사")
    assert quiet(boom) == 1
    out = capsys.readouterr()
    assert "비밀" not in out.out + out.err and "ValueError" in out.err


def test_보고서에는_숫자만_나온다(tmp_path, capsys):
    path = save(tmp_path, [("민수", "비밀 하나"), (None, "비밀 둘", "speech"), (None, "", None), (None, "암전.", "cue"), ("지영", "비밀 셋")])
    assert main(["rule", str(path)]) == 0
    out = capsys.readouterr()
    assert "비밀" not in out.out + out.err and "민수" not in out.out + out.err
    assert "음향·조명 1/1" in out.out


def test_망가진_파일도_글을_내지_않는다(tmp_path, capsys):
    path = tmp_path / "script.json"
    path.write_text('{"비밀": 민수', encoding="utf-8")
    assert main(["rule", str(path)]) == 1
    out = capsys.readouterr()
    assert "비밀" not in out.out + out.err


def test_견준_표에도_숫자만_나오고_고친_줄과_망친_줄을_센다(tmp_path, capsys, monkeypatch):
    class Fake:
        """이름 없는 줄은 모두 음향·조명이라고 확신하는 모델"""
        def predict(self, script, hidden=frozenset()):
            return [("cue", 0.9) if line["text"] else None for line in script["lines"]]

    monkeypatch.setattr("script_review.report.reviewers", lambda: {"한 줄 모델": [Fake()], "앞뒤 줄 모델": [Fake(), Fake()]})
    # 규칙은 "비밀 둘"을 앞사람의 대사로(맞음), "비밀 종소리"도 대사로(틀림) 읽는다
    path = save(tmp_path, [("민수", "비밀 하나"), (None, "비밀 둘", "speech"), (None, "비밀 종소리", "cue"), ("지영", "비밀 셋")])
    assert main(["compare", str(path)]) == 0
    out = capsys.readouterr()
    assert "비밀" not in out.out + out.err and "민수" not in out.out + out.err
    assert "앞뒤 줄 모델 2" in out.out and "고침 1, 망침 1" in out.out


def test_마지막_시험은_한_번만_본다(tmp_path, capsys, monkeypatch):
    class Fake:
        """이름 없는 줄은 모두 음향·조명이라고 확신하는 모델"""
        def predict(self, script, hidden=frozenset()):
            return [("cue", 0.9) if line["text"] else None for line in script["lines"]]

    path = save(tmp_path, [("민수", "비밀 하나"), (None, "비밀 둘", "speech"), (None, "비밀 종소리", "cue"), (None, "비밀 셋", "skip")])
    monkeypatch.setattr(report, "FINAL", tmp_path / "final.json")
    monkeypatch.setattr(report, "jury", Fake)
    assert main(["final", str(path)]) == 0
    first = (tmp_path / "final.json").read_text(encoding="utf-8")
    out = capsys.readouterr()
    assert "비밀" not in first + out.out + out.err and "민수" not in first + out.out + out.err
    # 정답 대사와 음향·조명. 규칙은 둘 다 대사로 읽고 모델은 둘 다 음향·조명이라고 한다. skip은 채점하지 않는다
    assert json.loads(first)["이름 없는 줄"]["script"] == {"정답": ["speech", "cue"], "규칙": ["speech", "speech"], "리딩": ["cue", "cue"], "확신": [0.9, 0.9]}
    assert "규칙 1, 리딩 1" in out.out and "고침 1, 망침 1" in out.out

    assert main(["final", str(path)]) == 1
    assert (tmp_path / "final.json").read_text(encoding="utf-8") == first
    assert "이미" in capsys.readouterr().err
