import { expect, test } from "vitest";
import { groupMove, line, move, showWith } from "./fixtures.js";
import { loadShows, removeShow, saveShow } from "../storage.js";

// 브라우저 저장소 흉내. 테스트는 진짜 저장소를 건드리지 않는다
function memory(values = {}) {
  return { getItem: (key) => values[key] ?? null, setItem: (key, value) => { values[key] = value; } };
}
const blocked = { getItem: () => { throw new Error("막힘"); }, setItem: () => { throw new Error("막힘"); } };

test("저장하고 읽으면 같다", () => {
  const s = memory();
  const show = showWith(
    [move("m", "a", 0, 1), line("l", "b", 0, 1), line("fx", null, 1, 1), groupMove("g1", "g", ["a", "b"], 1, 1, [0, 0], [1, 0])],
    { groups: [{ id: "g", name: "앙상블", color: "#475063", memberIds: ["a", "b"] }] },
  );
  expect(saveShow(s, show, 5)).toBe(true);
  expect(loadShows(s, 9)).toEqual({ shows: [{ ...show, updatedAt: 5 }], problem: null });
});

test("다른 탭에서 저장한 공연을 지우지 않는다", () => {
  const s = memory();
  saveShow(s, { ...showWith([]), id: "one" }, 1);
  saveShow(s, { ...showWith([]), id: "two" }, 2); // 다른 탭
  saveShow(s, { ...showWith([]), id: "one", title: "고침" }, 3);
  expect(loadShows(s, 9).shows.map((x) => [x.id, x.title])).toEqual([["one", "고침"], ["two", "햄릿"]]);
  removeShow(s, "one");
  expect(loadShows(s, 9).shows.map((x) => x.id)).toEqual(["two"]);
});

test("망가진 공연 하나만 빼고 나머지는 살린다. 뺀 것은 따로 남긴다", () => {
  const good = { ...showWith([]), id: "good" };
  const s = memory({ "blocking-note-shows": JSON.stringify({ version: 2, shows: [good, { id: "bad" }, null] }) });
  expect(loadShows(s, 9)).toEqual({ shows: [good], problem: "broken" });
  expect(JSON.parse(s.getItem("blocking-note-shows-broken-9"))).toEqual({ version: 2, shows: [{ id: "bad" }, null] });
  expect(loadShows(s, 10)).toEqual({ shows: [good], problem: null });
});

test("망가진 것을 따로 남길 자리가 없으면 원본을 덮어쓰지 않는다", () => {
  const good = { ...showWith([]), id: "good" };
  const text = JSON.stringify({ version: 2, shows: [good, { id: "bad" }] });
  const full = { getItem: () => text, setItem: () => { throw new Error("가득 참"); } };
  expect(loadShows(full, 9)).toEqual({ shows: [good], problem: "unavailable" });
});

test("모양이 틀린 공연은 저장하지 않아서, 다른 공연까지 못 읽게 되는 일이 없다", () => {
  const s = memory();
  saveShow(s, { ...showWith([]), id: "good" }, 1);
  const wrong = showWith([{ ...line("l", null, 0, 1), groupId: "g", memberIds: [] }], { id: "wrong", groups: [{ id: "g", name: "빈 그룹", color: "#475063", memberIds: [] }] });
  expect(saveShow(s, wrong, 2)).toBe(false);
  expect(loadShows(s, 9).shows.map((x) => x.id)).toEqual(["good"]);
});

test("망가진 기록은 원본을 남기고 빈 목록으로, 첫 구조의 기록은 건드리지 않는다", () => {
  const broken = '{"version":2,"shows":[{"id":1}]}';
  const s = memory({ "blocking-note": "옛것", "blocking-note-shows": broken });
  expect(loadShows(s, 9)).toEqual({ shows: [], problem: "broken" });
  expect(s.getItem("blocking-note-shows-broken-9")).toBe(broken);
  expect(s.getItem("blocking-note")).toBe("옛것");
  expect(loadShows(s, 10)).toEqual({ shows: [], problem: null }); // 열 때마다 복사본이 늘지 않는다
});

test("읽을 수는 있지만 모양이 틀린 기록을 가려낸다", () => {
  const problemOf = (show) => loadShows(memory({ "blocking-note-shows": JSON.stringify({ version: 2, shows: [show] }) }), 9).problem;
  expect(problemOf(showWith([]))).toBe(null);
  expect(problemOf(showWith([move("m", "없는 사람", 0, 1)]))).toBe("broken");
  expect(problemOf(showWith([move("m", "a", 0, 1, [0, 0])]))).toBe("broken"); // 점이 하나뿐인 길
  expect(problemOf(showWith([groupMove("m", "없는 그룹", ["a"], 0, 1, [0, 0], [1, 0])]))).toBe("broken");
  expect(problemOf(showWith([line("l", "a", "0", 1)]))).toBe("broken"); // 글자 "0"은 숫자가 아니다
  expect(problemOf(showWith([], { stage: { width: 99, depth: 8 } }))).toBe("broken");
  expect(problemOf(showWith([], { acts: [{ id: "x", starts: {}, setPieces: [], items: [] }] }))).toBe("broken"); // 시작 자리 없음
  expect(problemOf(showWith([], { acts: [] }))).toBe("broken");
  const withPiece = (piece) => showWith([], { acts: [{ ...showWith([]).acts[0], setPieces: [{ id: "p", name: "나무", x: 0, y: 4, ...piece }] }] });
  expect(problemOf(withPiece({}))).toBe(null); // 크기를 적기 전에 저장한 대도구
  expect(problemOf(withPiece({ shape: "box", w: 2, d: 1, angle: 0 }))).toBe(null);
  expect(problemOf(withPiece({ shape: "box", w: null, d: 1, angle: 0 }))).toBe("broken");
});

test("저장소를 쓸 수 없으면 알린다", () => {
  expect(loadShows(blocked, 9)).toEqual({ shows: [], problem: "unavailable" });
  expect(saveShow(blocked, showWith([]), 1)).toBe(false);
  expect(removeShow(blocked, "s1")).toBe(false);
});
