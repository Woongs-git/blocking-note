import { expect, test } from "vitest";
import { groupMove, line, move, showWith, times } from "./fixtures.js";
import { anchored, secondsAt, timeAtSecond } from "../flow/flow.js";
import { clockText, syncTime, tickStep, ticksOf, unusedFiles } from "../music/music.js";
import { addAct, removePeople, removeSetPiece } from "../show/show.js";
import { readView } from "../show/view.js";

const song = { id: "s", type: "song", name: "넘버", t: 0, d: 130 };
const withSong = (items) => showWith([song, ...items]);

test("음악의 초와 막대의 때를 서로 바꾼다", () => {
  expect(secondsAt(13)).toBeCloseTo(10);
  expect(timeAtSecond(10)).toBeCloseTo(13);
});

test("빈 시간에 긴 이동을 넣어도 다른 사람의 막대는 밀리지 않는다", () => {
  const items = [move("later", "b", 3, 1), line("cue", null, 5, 1)];
  expect(times(anchored.insertItems(items, [move("new", "a", 0, 4)], 2).items)).toEqual({ new: 2, later: 3, cue: 5 });
});

test("같은 사람의 막대와 부딪히면 그 사람의 것만 밀린다", () => {
  const items = [move("a1", "a", 3, 2), move("b1", "b", 3, 2)];
  const { items: result, now } = anchored.insertItems(items, [move("new", "a", 0, 2)], 3);
  expect(times(result)).toEqual({ new: 3, a1: 5, b1: 3 });
  expect(now).toBe(5);
});

test("지우거나 길이를 바꾸거나 옮겨도 뒤의 막대는 제 박자에 있다", () => {
  const items = [move("a1", "a", 0, 2), move("b1", "b", 4, 2)];
  expect(times(anchored.removeItem(items, "a1"))).toEqual({ b1: 4 });
  expect(times(anchored.resizeItem(items, "a1", 3.5))).toEqual({ a1: 0, b1: 4 });
  expect(times(anchored.replaceItems(items, [{ ...items[0], d: 1 }]).items)).toEqual({ a1: 0, b1: 4 });
  expect(times(anchored.moveItem(items, "a1", 8).items)).toEqual({ a1: 8, b1: 4 });
  expect(times(anchored.insertAtLine(items, [items[0]], [{ ...items[0], d: 1 }], 0))).toEqual({ a1: 0, b1: 4 });
});

test("다 같이 하는 같은 말은 길이도 함께 바뀐다", () => {
  const items = [line("x", "a", 0, 2, "하나"), line("y", "b", 0, 2, "하나")];
  expect(anchored.resizeItem(items, "x", 3).map((i) => i.d)).toEqual([3, 3]);
});

test("배역이나 대도구를 지워도 박자는 그대로다", () => {
  const show = withSong([move("a1", "a", 0, 2), groupMove("g", "g", ["a", "b"], 4, 2, [0, 0], [1, 0]), move("b1", "b", 8, 1)]);
  show.groups = [{ id: "g", name: "댄서", color: "#475063", memberIds: ["a", "b"] }];
  expect(removePeople(show, ["a"]).acts[0].items.map((i) => i.t)).toEqual([0, 4, 8]);
  const set = withSong([{ ...move("p", null, 0, 2), pieceId: "desk" }, move("b1", "b", 8, 1)]);
  set.acts[0].setPieces = [{ id: "desk", name: "책상", x: 0, y: 4 }];
  expect(times(removeSetPiece(set, 0, "desk").acts[0].items)).toEqual({ s: 0, b1: 8 });
});

test("화면의 때와 음악이 어긋나면 음악에 맞춘다. 조금이면 그대로 둬서 떨리지 않게 한다", () => {
  expect(syncTime(13, 13.03)).toBe(13);
  expect(syncTime(13, 13.65)).toBe(13.65);
  expect(syncTime(13, null)).toBe(13); // 노래가 없거나 아직 소리가 안 난다
});

test("새 장에는 노래가 따라가지 않는다", () => {
  expect(addAct(withSong([]), "act2").acts[1].items).toEqual([]);
});

test("새로고침해도 음악의 보던 때로 돌아온다", () => {
  expect(readView(withSong([]), JSON.stringify({ actIndex: 0, now: 50 })).now).toBe(50);
});

test("시간 눈금은 글자가 겹치지 않는 가장 촘촘한 간격이다", () => {
  expect([100, 30, 12, 5, 1].map(tickStep)).toEqual([1, 2, 5, 15, 60]);
});

test("눈금은 0초부터 음악이 끝날 때까지다", () => {
  expect(ticksOf(12, 5)).toEqual([0, 5, 10]);
  expect(ticksOf(10, 5)).toEqual([0, 5, 10]);
});

test("지금 시간은 아직 안 지난 초를 미리 보여 주지 않는다", () => {
  expect(clockText(59.9)).toBe("0:59");
  expect(clockText(75)).toBe("1:15");
  expect(clockText(secondsAt(timeAtSecond(29)))).toBe("0:29"); // 소수 계산으로 28.999…가 되어도
});

test("앞을 다듬은 노래의 눈금은 파일의 시간으로 나온다", () => {
  expect(ticksOf(10, 5, 3)).toEqual([5, 10]);
  expect(ticksOf(10, 5)).toEqual([0, 5, 10]);
});

test("저장된 글 어디에도 적혀 있지 않은 음악 파일만 안 쓰는 것이다", () => {
  const shows = JSON.stringify({ shows: [{ acts: [{ items: [{ id: "whole", type: "song" }, { id: "piece", type: "song", file: "cut" }] }] }] });
  const broken = JSON.stringify({ shows: [{ acts: [{ music: { id: "old" } }] }] }); // 읽지 못해 따로 남겨 둔 공연
  expect(unusedFiles(["whole", "cut", "old", "gone"], [shows, broken])).toEqual(["gone"]);
  expect(unusedFiles(["gone"], [])).toEqual(["gone"]);
});
