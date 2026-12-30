import test from "node:test";
import assert from "node:assert/strict";
import { traceLines } from "../../src/model/script/trace.js";

const kinds = (source, known) => traceLines(source, known).map((l) => l.kind);

test("줄마다 이름표와 규칙의 답을 찾는다", () => {
  const lines = traceLines("민수: 우산 있어?\n지영: 없어.\n\n멀리서 천둥소리.\n\n그럼 뛰자", []);
  assert.deepEqual(lines.map((l) => [l.name, l.text, l.kind]), [
    ["민수", "우산 있어?", "speech"], ["지영", "없어.", "speech"], [null, "", null],
    [null, "멀리서 천둥소리.", "cue"], [null, "", null], [null, "그럼 뛰자", "direction"],
  ]);
});

test("규칙이 합친 줄도 원문의 줄마다 답이 있다", () => {
  const lines = traceLines("민수: 오늘은 집에\n가지 말자.\n지영: 응.", []);
  assert.deepEqual(lines.map((l) => [l.name, l.kind, l.row]), [["민수", "speech", 0], [null, "speech", 0], ["지영", "speech", 1]]);
});

test("이름만 있는 줄, 이름 뒤의 괄호, 쪽 번호", () => {
  assert.deepEqual(kinds("민수\n안녕.\n민수\n그래."), ["speech", "speech", "speech", "speech"]);
  assert.equal(traceLines("민수(웃으며): 가자\n지영: 응", [])[0].text, "(웃으며) 가자");
  assert.deepEqual(kinds("민수: 응.\n- 12 -\n지영: 그래."), ["speech", null, "speech"]);
});

test("'장소:' 같은 머리말은 대사가 아니다", () => {
  assert.equal(kinds("장소: 거실\n민수: 안녕.")[0], "direction");
});

test("맞추지 못하면 줄 번호만 알리고 글은 알리지 않는다", () => {
  const broken = () => [{ names: [], text: "전혀 다른 글" }];
  assert.throws(() => traceLines("비밀 대사", [], broken), (e) => /1번째 줄/.test(e.message) && !e.message.includes("비밀"));
});

// 앱의 테스트에 있는 여러 방식의 대본. 덩어리의 글을 줄에서 다시 모으면 규칙이 낸 글과 같아야 한다
test("이름을 적는 방식이 달라도 줄이 밀리지 않는다", () => {
  const samples = [
    ["[민수] 어디 가?\n[지영] (웃으며) 집에.", ["민수", "지영"]],
    ["[민수]\n어디 가?\n[지영]\n집에.\n[민수]\n응.\n[지영]\n그래.", ["민수", null, "지영", null, "민수", null, "지영", null]],
    ["민수\t어디 가?\n지영\t집에.\n민수\t응.\n지영\t그래.", ["민수", "지영", "민수", "지영"]],
    ["민수, 지영: 만세!\n민수: 응.", ["민수, 지영", "민수"]],
    ["민수: 민수: 라고 썼어.\n지영: 응.", ["민수", "지영"]],
    ["민수: 어디 가?\n(지영을 본다)\n대답해.", ["민수", null, null]],
    ["민수: 조용히 해.\n\n사이.\n\n나는 매일 일하는데\n머리가 아파.\n지영: 응.", ["민수", null, null, null, null, null, "지영"]],
    ["(지영이 천천히\n걸어 나간다.)\n민수: 응.\n지영: 네.", [null, null, "민수", "지영"]],
  ];
  for (const [source, names] of samples) {
    const lines = traceLines(source, []);
    assert.equal(lines.length, source.split("\n").length);
    assert.deepEqual(lines.map((l) => l.name), names);
    assert.ok(lines.every((l) => (l.raw === "") === (l.kind === null)));
  }
});

test("이름만 있고 말이 없는 줄이 있어도 멈추지 않는다", () => {
  assert.deepEqual(kinds("민수\n안녕.\n지영\n응.\n민수\n네.\n지영\n그래.\n민수"), [...Array(8).fill("speech"), null]);
});

test("낱말 사이가 두 칸인 대본에서 쉼표 붙은 이름도 줄이 밀리지 않는다", () => {
  const lines = traceLines("민수  안녕.\n민수,  의자에  앉는다.\n지영  응.\n민수,  다시  선다.\n지영  끝.", ["민수", "지영"]);
  assert.deepEqual(lines.map((l) => [l.name, l.text]), [["민수", "안녕."], ["민수", "의자에  앉는다."], ["지영", "응."], ["민수", "다시  선다."], ["지영", "끝."]]);
});

test("규칙이 이름만 있는 줄을 대사로 넣어도 줄이 밀리지 않는다", () => {
  const all = "민수/지영/도윤";
  const lines = traceLines(`${all}\t-걸\n지영\t응.\n${all}\t하나!\n\n${all}\n헤이!\n지금\n\n지영\t끝.`, ["민수", "지영", "도윤"]);
  assert.deepEqual(lines.slice(4, 7).map((l) => [l.text, l.name, l.row]), [[all, null, 3], ["헤이!", null, 3], ["지금", null, 3]]);
  assert.equal(lines.at(-1).name, "지영");
});

test("이름 다음 줄의 대사가 같은 이름으로 시작해도 이름은 이름이다", () => {
  const lines = traceLines("민수\n민수야 놀자!\n\n지영\n싫어.\n\n민수\n민수는 간다!", ["민수", "지영"]);
  assert.deepEqual(lines.slice(0, 2).map((l) => [l.name, l.text]), [["민수", ""], [null, "민수야 놀자!"]]);
});
