import json

from kaggle_files import notebook, safe_data


def work(title, **more):
    return {"title": title, "names": ["민수"], "lines": [{"raw": "민수: 가자", "text": "가자", "name": "민수", "label": "speech"}], **more}


def test_연습용과_점검용만_담는다():
    works = [work("가"), work("나"), work("시험"), work("모르는 대본")]
    data = safe_data(works, {"가": "train", "나": "val", "시험": "test"})
    assert [(d["title"], d["split"]) for d in data] == [("가", "train"), ("나", "val")]
    assert data[0]["lines"] == [{"text": "가자", "name": True, "label": "speech", "cast": False}]


def test_노트북의_코드는_모두_파이썬으로_읽힌다():
    cells = json.loads(notebook())["cells"]
    code = "\n".join("".join(cell["source"]) for cell in cells if cell["cell_type"] == "code")
    compile(code, "notebook", "exec")
    assert "from script_review" not in code
