import { expect, test } from "vitest";
import { path } from "./fixtures.js";
import { displayPath, finishPath, isBackstage, pathLength, pathsFrom, pointAlong, trimEnd } from "./path.js";

test("길이는 점과 점 사이를 모두 더한 것이다", () => {
  expect(pathLength(path([0, 0], [3, 4], [3, 10]))).toBe(11);
});

test("떨림을 다듬어도 양 끝은 그대로다", () => {
  expect(finishPath(path([0, 0], [1, 1], [2, 0]))).toEqual(path([0, 0], [1, 0.13], [2, 0]));
});

test("거의 안 움직인 것은 길이 아니지만, 한 바퀴 돈 것은 길이다", () => {
  expect(finishPath(path([0, 0], [0.05, 0]))).toBeNull();
  expect(finishPath(path([0, 0], [3, 0], [3, 3], [0, 0]))).not.toBeNull();
});

test("함께 그리면 모두 같은 모양으로 간다", () => {
  expect(pathsFrom({ a: { x: 1, y: 1 }, b: { x: 5, y: 2 } }, path([0, 0], [2, 0]))).toEqual({
    a: path([1, 1], [3, 1]),
    b: path([5, 2], [7, 2]),
  });
});

test("출발 자리가 바뀌면 앞쪽을 당겨 잇고, 도착은 그대로다", () => {
  expect(displayPath(path([0, 0], [2, 0], [4, 0]), { x: 0, y: 2 })).toEqual(path([0, 2], [2, 1], [4, 0]));
});

test("길을 따라 걸어간 위치를 찾는다", () => {
  const corner = path([0, 0], [4, 0], [4, 4]);
  expect(pointAlong(corner, 0)).toEqual({ x: 0, y: 0 });
  expect(pointAlong(corner, 0.75)).toEqual({ x: 4, y: 2 });
  expect(pointAlong(corner, 1)).toEqual({ x: 4, y: 4 });
});

test("화살촉 자리만큼 끝을 자른다", () => {
  expect(trimEnd(path([0, 0], [4, 0]), 1)).toEqual(path([0, 0], [3, 0]));
});

test("클릭으로 반대쪽 윙에 갈 때만 무대 뒤로 간다", () => {
  expect(isBackstage(path([-11, 4], [11, 4]))).toBe(true);
  expect(isBackstage(path([-11, 4], [0, 2], [11, 4]))).toBe(false); // 직접 그린 길
});
