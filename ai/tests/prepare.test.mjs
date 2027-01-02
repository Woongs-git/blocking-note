import test from "node:test";
import assert from "node:assert/strict";
import { applyLabels, clean, madeUpWorks, markedLines, toLines } from "../script_review/prepare.mjs";

const labels = (lines) => lines.map((l) => [l.name, l.label]);

test("벌어진 이름을 알아보고, 확실한 것만 표시한다", () => {
  const source = "        마을 끝에 있는 등대.\n가  람 언제 배가 들어온대요.\n나  루 다음 달에\n바람 자면 온다더라.\n(사이)";
  const lines = toLines(source, ["가람", "나루"], { indent: 4 });
  assert.deepEqual(labels(lines), [[null, "note"], ["가람", "speech"], ["나루", "speech"], [null, null], [null, "note"]]);
  assert.deepEqual([lines[1].raw, lines[1].text], ["가람: 언제 배가 들어온대요.", "언제 배가 들어온대요."]);
});

test("규칙의 짐작은 정답이 되지 않는다", () => {
  assert.equal(toLines("민수: 응.\n\n비가 온다.", ["민수"])[2].label, null);
});

test("이름을 적는 방식이 달라도 이름과 말을 나눈다", () => {
  const read = (line, names) => toLines(line, names).map((l) => [l.name, l.text])[0];
  assert.deepEqual(read("윤 선장댁 : (웃으며) 그래.", ["윤선장댁"]), ["윤선장댁", "(웃으며) 그래."]);
  assert.deepEqual(read(" 미 - 로 여기있어.", ["미-로"]), ["미-로", "여기있어."]);
  assert.deepEqual(read("보리(웃으며) 응.", ["보리"]), ["보리", "(웃으며) 응."]);
  assert.deepEqual(read("한솔夫人 네.", ["한솔", "한솔夫人"]), ["한솔夫人", "네."]);
});

test("이름으로 시작해도 대사가 아닌 줄", () => {
  const names = ["가람", "가"];
  assert.equal(toLines("가람, 대문을 나간다.", names)[0].name, null);
  assert.equal(toLines("가람의 뒤를 따른다.", names)[0].name, null);
  assert.deepEqual(labels(toLines(" 가람 대문을 나간다.", names, { indent: 1 })), [[null, "note"]]); // 들여 쓴 지문
  assert.deepEqual(labels(toLines("     가 모르고 있었지.", names, { wrap: 5 })), [[null, null]]); // 대사의 이어진 줄
});

test("말 없이 이름만 있는 줄은 정답이 없다", () => {
  assert.deepEqual(labels(toLines("민수", ["민수"])), [["민수", null]]);
});

test("괄호가 줄 끝까지 닫히지 않으면 표시하지 않는다", () => {
  assert.deepEqual(toLines("(천천히\n(웃으며) 그래 (운다)", []).map((l) => l.label), [null, null]);
});

test("옛 한글 저장 방식, 한자 옆의 소리, 위키의 표시를 정리한다", () => {
  assert.equal(clean(Uint8Array.from([0xb9, 0xd9, 0xba, 0xb8])), "바보"); // cp949
  assert.equal(clean(new TextEncoder().encode("\ufeff社長[사장] 山積[산\r\n적]해\n第一幕[편집]&#32;&#8203;끝")), "사장 산\n적해\n第一幕 끝");
});

test("한자와 소리 사이에서 줄이 바뀌어도 두 줄을 붙이지 않는다", () => {
  assert.equal(clean(new TextEncoder().encode("萬民[만민]의 敵\n[적] 기도")), "만민의 \n적 기도");
});

test("이름 뒤 괄호에 글자가 바로 붙으면 이름이 아니다", () => {
  assert.equal(toLines("선장(船長)들이 그물을 걷어 가고", ["선장"])[0].name, null);
  assert.equal(toLines("장(크게 웃으며", ["장"])[0].name, "장");
});

test("무대 밖의 소리는 들여 써도 대사다", () => {
  assert.deepEqual(labels(toLines("  가람의 소리 거기 누구요.\n  가람의 소리가 들린다.", ["가람", "가람의소리"], { indent: 1 })), [["가람의소리", "speech"], [null, "note"]]);
});

test("읽고 정한 정답을 줄에 적는다", () => {
  const lines = toLines("민수: 응.\n(비가 온다)\n끝", ["민수"]);
  const done = applyLabels(lines, [{ line: 1, text: "(비가 온다)", label: "cue" }, { line: 2, text: "끝", label: "skip" }]);
  assert.deepEqual(done.map((l) => [l.label, l.by]), [["speech", undefined], ["cue", "claude"], ["skip", "claude"]]);
});

test("줄이 밀려 글이 다르면 정답을 적지 않고 멈춘다", () => {
  assert.throws(() => applyLabels(toLines("가\n나", []), [{ line: 1, text: "가", label: "cue" }]), /2번째 줄/);
});

test("지어낸 장면을 작품으로 읽는다", () => {
  const [one, two] = madeUpWorks("# 가\n~ M1. 전주\n- 민아, 앉는다.\n민아: 안녕.\n+ 잘 지냈어?\n\n# 나\n지호: 응.");
  assert.deepEqual([one.title, one.madeUp, one.names, two.names], ["지어낸 장면: 가", true, ["민아"], ["지호"]]);
  assert.deepEqual(one.lines.map((l) => [l.name, l.text, l.label]), [
    [null, "M1. 전주", "cue"], [null, "민아, 앉는다.", "direction"], ["민아", "안녕.", "speech"], [null, "잘 지냈어?", "speech"], [null, "", null],
  ]);
  assert.throws(() => madeUpWorks("# 가\n표시 없는 줄"), /2번째 줄/);
});

test("탭이나 대괄호가 있을 때만 이름으로 본다", () => {
  const lines = markedLines("민수\t안녕.\n민수 등장.\n[지영] 왔어?\n민수(E), 지영\t함께!\n(지영)\t몰라\n음악\t시작\n지영\t\n(민수 /지영)", ["민수", "지영"]);
  assert.deepEqual(lines.map((l) => [l.name, l.text, l.label]), [
    ["민수", "안녕.", "speech"], [null, "민수 등장.", null], ["지영", "왔어?", "speech"], ["민수, 지영", "함께!", "speech"],
    ["지영", "몰라", "speech"], [null, "음악\t시작", null], ["지영", "", null], ["민수, 지영", "", null],
  ]);
  assert.equal(lines[0].raw, "민수\t안녕.");
});

test("탭 없이 적힌 이름은 따로 알려 준 것만 찾는다", () => {
  const lines = markedLines("방송(E) 알립니다.\n민수 가자.\n민수, 나간다.", ["민수", "방송"], ["방송(E)", "민수"]);
  assert.deepEqual(lines.map((l) => [l.raw, l.name, l.text]), [
    ["방송(E) 알립니다.", "방송", "알립니다."], ["민수 가자.", "민수", "가자."], ["민수, 나간다.", null, "민수, 나간다."],
  ]);
});

test("지어낸 장면에서 이름만 적힌 줄은 다음 줄부터 노랫말이 이어진다는 표시다", () => {
  const [work] = madeUpWorks("# 노래\n가람:\n+ 해가 뜨네");
  assert.deepEqual(work.names, ["가람"]);
  assert.deepEqual(work.lines[0], { raw: "가람:", text: "", name: "가람", label: null });
});
