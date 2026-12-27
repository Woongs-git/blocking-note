import { expect, test } from "vitest";
import { path, sample } from "./fixtures.js";
import { addPerson, addSetPiece, createShow } from "./show.js";
import { loadShow, saveShow } from "./storage.js";

// 브라우저 저장소를 흉내 낸 가짜 저장소
function memory(items) {
  return { getItem: (key) => items[key] ?? null, setItem: (key, value) => { items[key] = value; } };
}

test("저장한 것이 없으면 빈 장면, 저장하고 다시 읽으면 똑같다", () => {
  const s = memory({});
  expect(loadShow(s)).toEqual({ show: createShow(), focusId: "me", problem: null });
  const full = addSetPiece(addPerson(sample, "민수", "a1"), "나무", "p1");
  expect(saveShow(s, full, "a1")).toBe(true);
  expect(loadShow(s)).toEqual({ show: full, focusId: "a1", problem: null });
});

test("고른 사람이 없는 사람이면 첫 사람으로 바꾼다", () => {
  const s = memory({});
  saveShow(s, sample, "없음");
  expect(loadShow(s)).toEqual({ show: sample, focusId: "me", problem: null });
});

const withCue = (change) =>
  JSON.stringify({ ...sample, cues: [{ id: "c1", line: "", speakerId: null, memo: "", moves: {}, ...change }] });

test.each([
  ["글자가 깨짐", "{깨짐"],
  ["null", "null"],
  ["목록이 없음", '{"version":1}'],
  ["사람이 없음", '{"version":1,"people":[],"setPieces":[],"cues":[]}'],
  ["다른 버전", JSON.stringify({ ...sample, version: 2 })],
  ["점이 하나뿐인 길", withCue({ moves: { me: { path: path([0, 0]) } } })],
  ["숫자가 아닌 좌표", withCue({ moves: { me: { path: path([0, 0], ["1", 0]) } } })],
  ["없는 사람의 길", withCue({ moves: { a1: { path: path([0, 0], [1, 0]) } } })],
  ["없는 사람의 대사", withCue({ line: "가지 마", speakerId: "a1" })],
])("망가진 기록은 원본을 남기고 새로 시작한다: %s", (_name, bad) => {
  const s = memory({ "blocking-note": bad });
  expect(loadShow(s, 7)).toEqual({ show: createShow(), focusId: "me", problem: "broken" });
  expect(s.getItem("blocking-note-broken-7")).toBe(bad);
});

test("저장소를 쓸 수 없으면 알려 준다", () => {
  const fail = () => { throw new Error("막힘"); };
  expect(saveShow({ getItem: () => null, setItem: fail }, sample, "me")).toBe(false);
  expect(loadShow({ getItem: fail, setItem: () => {} }).problem).toBe("unavailable");
  expect(loadShow({ getItem: () => "{깨짐", setItem: fail }).problem).toBe("unavailable"); // 원본을 남기지 못함
});
