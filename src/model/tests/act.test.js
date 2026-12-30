import { expect, test } from "vitest";
import { positionAt, pathOf, routeText, trailOf } from "../stage/act.js";
import { move, showWith, stage, path, dance } from "./fixtures.js";

const walk = { starts: { a: { x: -7, y: 6 } }, setPieces: [], items: [move("m1", "a", 1, 2, [-7, 6], [1, 6]), move("m2", "a", 3, 1, [1, 6], [1, 2])] };

test("어떤 순간의 자리", () => {
  expect(positionAt(walk, "a", 0, stage)).toEqual({ x: -7, y: 6 }); // 시작 전
  expect(positionAt(walk, "a", 2, stage)).toEqual({ x: -3, y: 6 }); // 걷는 중
  expect(positionAt(walk, "a", 3, stage)).toEqual({ x: 1, y: 6 }); // 막 도착
  expect(positionAt(walk, "a", 9, stage)).toEqual({ x: 1, y: 2 }); // 다 끝난 뒤
});

test("앞 이동을 지워도 길이 이어진다", () => {
  const act = { ...walk, items: [walk.items[1]] };
  expect(pathOf(act, act.items[0], "a", stage)).toEqual(path([-7, 6], [1, 2]));
});

test("윙에서 반대쪽 윙으로 가면 백스테이지로 돌아간다", () => {
  const act = { ...walk, items: [move("m", "a", 0, 2, [-7, 6], [7, 6])] };
  expect(positionAt(act, "a", 1, stage)).toEqual({ x: 0, y: 9 }); // 절반이면 백스테이지 한가운데
  expect(positionAt(act, "a", 2, stage)).toEqual({ x: 7, y: 6 });
  expect(act.items[0].path).toEqual(path([-7, 6], [7, 6])); // 적어 둔 것은 그대로
});

const spots = (show, t) => ["a", "b"].map((id) => positionAt(show.acts[0], id, t, stage));

test("대형 그대로 움직이고, 한 명이 빠져나온 뒤에도 함께 간다", () => {
  expect(spots(dance, 1)).toEqual(path([0, 5], [2, 5]));
  expect(spots(dance, 2)).toEqual(path([2, 4], [4, 4]));
  expect(spots(dance, 3)).toEqual(path([2, 1], [4, 4]));
  expect(spots(dance, 4)).toEqual(path([3, 1], [5, 4]));
});

test("한 번 계산한 길은 기억해 두고, 막대나 무대 크기가 바뀌면 새로 계산한다", () => {
  const item = walk.items[1];
  const first = pathOf(walk, item, "a", stage);
  expect(pathOf(walk, item, "a", stage)).toBe(first);
  expect(positionAt({ ...walk, items: [item] }, "a", 3, stage)).toEqual({ x: -7, y: 6 });
  expect(positionAt(walk, "a", 0, { width: 6, depth: 8 })).toEqual({ x: -7, y: 6 });
  expect(pathOf(walk, item, "a", { width: 6, depth: 8 })).not.toBe(first);
});

test("이동이 어디서 어디로 가는지 글로 알려 준다. 그룹은 사람마다 자리가 달라서 적지 않는다", () => {
  expect(routeText(walk, walk.items[1], stage)).toEqual({ from: "상수 1 · 업 6", to: "상수 1 · 업 2" });
  expect(routeText(dance.acts[0], dance.acts[0].items[0], stage)).toBe(null);
});

test("고른 사람의 길: 온 길은 걸은 만큼, 아직 안 간 길은 없다", () => {
  const act = showWith([
    move("m1", "a", 0, 2, [0, 0], [4, 0]),
    move("m2", "a", 5, 2, [4, 0], [4, 4]),
    move("other", "b", 0, 2, [0, 0], [1, 0]),
  ], {}).acts[0];
  act.starts.a = { x: 0, y: 0 };
  const walked = (now) => trailOf(act, "a", now, stage).map((way) => way.walked?.at(-1) ?? null);
  expect(trailOf(act, "a", 0, stage).map((way) => way.id)).toEqual(["m1", "m2"]); // 다른 사람의 길은 없다
  expect(walked(0)).toEqual([null, null]);
  expect(walked(1)).toEqual([{ x: 2, y: 0 }, null]); // 반쯤 걸었다
  expect(walked(3)).toEqual([{ x: 4, y: 0 }, null]); // 다 걷고 서 있다
  expect(walked(6)).toEqual([{ x: 4, y: 0 }, { x: 4, y: 2 }]);
});
