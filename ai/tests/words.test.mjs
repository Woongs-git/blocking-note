import test from "node:test";
import assert from "node:assert/strict";
import { readByRule } from "../moves/byRule.mjs";
import { hideNames } from "../moves/names.mjs";

const piece = (id, name) => ({ id, name });
const [P, G, T] = ["\uE000", "\uE001", "\uE002"]; // 배역, 그룹, 대도구를 가린 기호

// people, groups: 이름들. id는 이름과 같게 둔다
function hide(text, { people = ["민수", "지영"], groups = [], pieces = [piece("p1", "소파")] } = {}) {
  const named = (names) => names.map((name) => ({ id: name, name }));
  return hideNames(text, { people: named(people), groups: named(groups) }, { setPieces: pieces });
}

test("배역과 대도구의 이름을 기호 하나로 가린다", () => {
  assert.deepEqual(hide("민수가 소파로 간다"), {
    text: `${P}가 ${T}로 간다`,
    names: [{ at: 0, name: "민수", kind: "person", ids: ["민수"] }, { at: 3, name: "소파", kind: "piece", ids: ["p1"] }],
  });
});

test("그룹도 가린다", () => {
  assert.equal(hide("앙상블이 나온다", { groups: ["앙상블"] }).text, `${G}이 나온다`);
});

test("긴 이름부터 찾는다", () => {
  const { text, names } = hide("민수네 집으로", { pieces: [piece("p1", "민수네 집")] });
  assert.equal(text, `${T}으로`);
  assert.equal(names.length, 1);
});

test("성을 뺀 이름도 찾고, 둘에게 맞으면 둘 다 적는다", () => {
  assert.deepEqual(hide("민수가 간다", { people: ["김민수"] }).names[0].ids, ["김민수"]);
  assert.deepEqual(hide("민수가 간다", { people: ["김민수", "박민수"] }).names[0].ids, ["김민수", "박민수"]);
  assert.deepEqual(hide("민수가 간다", { people: ["김민수", "민수"] }).names[0].ids, ["민수"]); // 똑같은 이름이 먼저다
});

test("이름이 같은 대도구는 모두 적는다", () => {
  assert.deepEqual(hide("의자로", { pieces: [piece("p1", "의자"), piece("p2", "의자")] }).names[0].ids, ["p1", "p2"]);
});

test("한 글자 이름은 뒤에 조사나 빈칸이 올 때만 찾는다", () => {
  const options = { people: ["진"], pieces: [piece("p1", "문")] };
  assert.equal(hide("진이 문으로 간다", options).text, `${P}이 ${T}으로 간다`);
  assert.deepEqual(hide("사진을 보며 문제를 푼다", options).names, []);
});

// 번호 한 칸은 1m. 하수와 상수의 번호는 센터에서, 업의 번호는 객석 쪽 끝에서 센다. 말하지 않은 쪽은 null
for (const [text, x, y, rest] of [
  ["하수 4,2로 이동", -4, 2, "로 이동"],
  ["상수4 ,2에 선다", 4, 2, "에 선다"],
  ["하수3 업6 에 선다", -3, 6, " 에 선다"],
  ["상수 2,6번에 선다", 2, 6, "에 선다"],
  ["센터 1번에 선다", 0, 1, "에 선다"],
  ["센터 업3으로", 0, 3, "으로"],
  ["업6번으로 이동", null, 6, "으로 이동"],
  ["하수 3번으로", -3, null, "으로"],
  ["상수 2.5,3으로", 2.5, 3, "으로"],
  ["하수 5,1.5에 선다", -5, 1.5, "에 선다"],
  ["상수2,업5로", 2, 5, "로"],
  ["하수 6, 업 3으로", -6, 3, "으로"],
  ["다운 2번으로", null, 2, "으로"],
  ["센터 다운1로", 0, 1, "로"],
]) test(`번호 자리를 기호 하나로 가린다: ${text}`, () => {
  const found = hide(text);
  assert.equal(found.text, `\uE003${rest}`);
  assert.deepEqual(found.names, [{ at: 0, name: text.slice(0, text.length - rest.length), kind: "spot", x, y }]);
});

test("'각' 뒤의 번호는 하수인지 상수인지 모르는 자리다", () => {
  for (const text of ["각 5,3에 선다", "각각 5,3에 선다", "각자 5,3에 선다"]) {
    const { text: hidden, names } = hide(text);
    assert.equal(hidden, `${text.split(" ")[0]} \uE003에 선다`);
    assert.deepEqual(names, [{ at: text.indexOf("5"), name: "5,3", kind: "spot", x: 5, y: 3, anySide: true }]);
  }
});

test("이름과 번호 자리를 함께 가려도 자리가 맞는다", () => {
  const { text, names } = hide("민수 하수 4,2에서 소파로");
  assert.equal(text, `${P} \uE003에서 ${T}로`);
  assert.deepEqual(names.map(({ at, kind }) => [at, kind]), [[0, "person"], [2, "spot"], [6, "piece"]]);
});

for (const text of ["하수로 3걸음", "하수 3걸음", "하수 12걸음", "상수 2미터", "센터 2명", "업 3번째 줄", "하수로 간다", "수업 6번", "하수 3.5걸음", "상수 1.5미터", "각 2,3명", "생각 4,2에", "1,2절"]) {
  test(`자리가 아닌 숫자는 그대로 둔다: ${text}`, () => assert.deepEqual(hide(text).names, []));
}

test("무대에 없는 곳은 그대로 둔다", () => {
  assert.deepEqual(hide("창가로 간다"), { text: "창가로 간다", names: [] });
});

// 규칙으로 읽고 [이름표, 가리킨 글]로 바꾼다. 가린 이름은 되돌린다
function read(text) {
  const hidden = hide(text, { pieces: [piece("p1", "소파"), piece("p2", "단상")] });
  const nameAt = new Map(hidden.names.map(({ at, name }) => [at, name]));
  return readByRule(hidden.text).map(({ label, start, end }) => [label, [...hidden.text].slice(start, end).map((char, i) => nameAt.get(start + i) ?? char).join("")]);
}

for (const [text, spans] of [
  ["민수가 소파 뒤로 뛰어간다", [["who", "민수"], ["to", "소파"], ["beside", "뒤"], ["pace", "뛰어"]]],
  ["민수와 지영이 하수로 간다", [["who", "민수"], ["who", "지영"], ["to", "하수"]]],
  ["민수 소파에서 다운 센터로", [["who", "민수"], ["from", "소파"], ["to", "다운 센터"]]],
  ["민수가 앞으로 두 걸음 나온다", [["who", "민수"], ["to", "앞"], ["far", "두 걸음"]]],
  ["모두 퇴장한다", [["who", "모두"], ["to", "퇴장"]]],
  ["민수가 하수로 퇴장한다", [["who", "민수"], ["to", "하수"], ["to", "퇴장"]]],
  ["민수가 지영에게 급히 다가간다", [["who", "민수"], ["to", "지영"], ["pace", "급히"]]],
  ["민수가 창가로 간다", [["who", "민수"], ["to", "창가"]]],
  ["민수 → 소파", [["who", "민수"], ["to", "소파"]]],
  ["민수 하수 4,2로 이동", [["who", "민수"], ["to", "하수 4,2"]]],
  ["민수가 단상에 올라간다", [["who", "민수"], ["to", "단상"]]],
]) test(`규칙이 읽는다: ${text}`, () => assert.deepEqual(read(text), spans));

for (const text of ["민수가 소파를 바라본다", "민수가 소파에 앉아 있다", "민수가 뒤를 돌아본다", "멀리서 천둥소리", "민수가 지영에게 말한다", ""]) {
  test(`이동이 아니면 이름표가 없다: ${text}`, () => assert.deepEqual(read(text), []));
}
