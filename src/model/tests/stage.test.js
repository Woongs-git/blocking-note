import { expect, test } from "vitest";
import { stage, path } from "./fixtures.js";
import { clampPoint, clampOffset, positionLabel, idsInBox, newPersonSpot, resizePoint, wingsOf, gridLines, numberEvery, readGridSize } from "../stage/stage.js";

test("위치를 실제 미터로 읽는다", () => {
  expect(positionLabel({ x: -7, y: 6 }, stage)).toBe("하수 윙");
  expect(positionLabel({ x: 0.2, y: 4 }, stage)).toBe("센터 · 업 4");
  expect(positionLabel({ x: 3.6, y: 2 }, stage)).toBe("상수 4 · 업 2");
  expect(positionLabel({ x: -3, y: 9 }, stage)).toBe("무대 뒤 · 하수 3");
  expect(positionLabel({ x: 0, y: 9 }, stage)).toBe("무대 뒤 · 센터");
});

test("여러 명이 가장자리에 닿으면 다 같이 멈춘다", () => {
  expect(clampOffset(path([0, 4], [5, 4]), { x: 9, y: 9 }, stage)).toEqual({ x: 3, y: 6 });
});

test("백스테이지를 숨기면 여러 명도 무대 끝에서 멈춘다", () => {
  expect(clampOffset(path([0, 4], [5, 6]), { x: 0, y: 9 }, stage, 0)).toEqual({ x: 0, y: 2 });
  expect(clampOffset(path([0, 9], [5, 6]), { x: 0, y: 1 }, stage, 0)).toEqual({ x: 0, y: 0 }); // 이미 뒤에 있는 사람이 끌려 내려오지 않는다
});

test("무대가 커지면 무대 위는 비율대로, 윙은 끝에서의 거리대로", () => {
  const big = { width: 20, depth: 10 };
  expect(resizePoint({ x: 3, y: 4 }, stage, big)).toEqual({ x: 5, y: 5 });
  expect(resizePoint({ x: -7, y: 6 }, stage, big)).toEqual({ x: -11, y: 7.5 });
  expect(resizePoint({ x: 3, y: 9 }, stage, big)).toEqual({ x: 5, y: 11 }); // 백스테이지도 무대 끝에서의 거리대로
});

test("처음 16명은 서로 다른 윙 자리에 선다", () => {
  const spots = Array.from({ length: 16 }, (_, i) => newPersonSpot(i, stage));
  expect(new Set(spots.map((p) => `${p.x},${p.y}`)).size).toBe(16);
  expect(spots.every((p) => Math.abs(p.x) === 7 && p.y > 0 && p.y < 8)).toBe(true);
});

test("네모 안에 있는 사람만 고른다", () => {
  const positions = { a: { x: -2, y: 1 }, b: { x: 3, y: 5 }, c: { x: 7, y: 7 } };
  expect(idsInBox(positions, { x: 4, y: 6 }, { x: -3, y: 0 })).toEqual(["a", "b"]);
});
test("윙과 백스테이지의 끝에서 멈춘다", () => {
  expect(clampPoint({ x: -20, y: 20 }, stage)).toEqual({ x: -8, y: 10 });
  expect(clampPoint({ x: 20, y: 20 }, stage, 0)).toEqual({ x: 8, y: 8 }); // 백스테이지를 숨겼을 때
});

test("하수 윙과 상수 윙의 폭이 다르면 각자의 끝까지 간다", () => {
  const uneven = { ...stage, wingLeft: 4, wingRight: 1 };
  expect(clampPoint({ x: -20, y: 3 }, uneven)).toEqual({ x: -10, y: 3 });
  expect(clampPoint({ x: 20, y: 3 }, uneven)).toEqual({ x: 7, y: 3 });
  expect(clampOffset(path([-5, 4], [5, 4]), { x: 9, y: 0 }, uneven)).toEqual({ x: 2, y: 0 });
  expect(clampOffset(path([-5, 4], [5, 4]), { x: -9, y: 0 }, uneven)).toEqual({ x: -5, y: 0 });
  expect([0, 1].map((i) => newPersonSpot(i, uneven).x)).toEqual([-8, 6.5]); // 새 배역은 윙 가운데에 선다
});

test("윙 폭을 적기 전의 공연은 2m, 하나만 적던 공연은 양쪽이 그 폭이다", () => {
  expect(wingsOf(stage)).toEqual({ left: 2, right: 2 });
  expect(wingsOf({ ...stage, wing: 5 })).toEqual({ left: 5, right: 5 });
});

test("윙을 넓혀도 있던 자리는 그대로고, 좁히면 그쪽 윙 끝으로 들어온다", () => {
  expect(resizePoint({ x: -7, y: 6 }, stage, { ...stage, wingLeft: 5, wingRight: 1 })).toEqual({ x: -7, y: 6 });
  const wide = { ...stage, wingLeft: 4, wingRight: 4 };
  expect(resizePoint({ x: -10, y: 6 }, wide, { ...wide, wingLeft: 1 })).toEqual({ x: -7, y: 6 });
  expect(resizePoint({ x: 10, y: 6 }, wide, { ...wide, wingLeft: 1 })).toEqual({ x: 10, y: 6 });
});

test("격자는 센터와 다운 끝에서 고른 간격으로 세고, 두 칸마다 진하다", () => {
  const at = (lines) => lines.map((line) => line.at);
  const two = gridLines(stage, 2); // 12 x 8m
  expect(at(two.columns)).toEqual([-4, -2, 2, 4]); // 센터와 무대 끝에는 이미 선이 있다
  expect(two.rows).toEqual([{ at: 2, strong: false }, { at: 4, strong: true }, { at: 6, strong: false }]);
  expect(gridLines(stage, 0.5).rows).toHaveLength(15);
  expect(at(gridLines({ width: 5, depth: 7 }, 3).rows)).toEqual([3, 6]); // 나누어떨어지지 않으면 끝 칸이 작다
});

test("저장해 둔 격자 크기가 없거나 이상하면 1m", () => {
  expect(readGridSize("0.5")).toBe(0.5);
  expect([null, "", "7", "abc"].map(readGridSize)).toEqual([1, 1, 1, 1]);
});

test("격자 숫자는 1미터보다 잘게 적지 않고, 붙을 만큼 좁으면 건너뛴다", () => {
  expect(numberEvery(0.5, 60)).toBe(1); // 0.5m 격자에도 1, 2, 3
  expect(numberEvery(1, 60)).toBe(1);
  expect(numberEvery(3, 60)).toBe(3); // 3, 6, 9
  expect(numberEvery(1, 20)).toBe(2); // 아주 넓은 무대
  expect(numberEvery(1, 5)).toBe(8);
});
