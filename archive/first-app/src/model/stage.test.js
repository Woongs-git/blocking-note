import { expect, test } from "vitest";
import { clampOffset, clampPoint, idsInBox, positionLabel } from "./stage.js";

test("위치를 무대 용어로 읽는다", () => {
  expect(positionLabel({ x: -8, y: 4 })).toBe("하수 8 · 업 4");
  expect(positionLabel({ x: 0.198, y: 6.235 })).toBe("센터 · 업 6"); // 가까운 정수로
  expect(positionLabel({ x: 2, y: 0 })).toBe("상수 2 · 업 0");
});

test("10보다 바깥은 윙이다", () => {
  expect(positionLabel({ x: -11, y: 4 })).toBe("하수 윙");
  expect(positionLabel({ x: 10.3, y: 4 })).toBe("상수 윙");
});

test("범위를 벗어난 위치는 가장자리에서 멈춘다", () => {
  expect(clampPoint({ x: 15, y: -2 })).toEqual({ x: 12, y: 0 });
  expect(clampPoint({ x: -15, y: 12 }, 10)).toEqual({ x: -10, y: 10 });
});

test("움직일 거리를 가장자리까지 남은 만큼으로 줄인다", () => {
  expect(clampOffset([{ x: 11, y: 8 }], { x: 5, y: 5 })).toEqual({ x: 1, y: 2 });
});

const three = { a: { x: 2, y: 3 }, b: { x: 5, y: 2 }, c: { x: 8, y: 3 } };

test("네모 안의 사람을 고른다. 어느 쪽에서 끌어도 같다", () => {
  expect(idsInBox(three, { x: 6, y: 5 }, { x: 1, y: 1 })).toEqual(["a", "b"]);
  expect(idsInBox(three, { x: 1, y: 1 }, { x: 5, y: 5 })).toEqual(["a", "b"]); // 선 위도 포함
});

test("여러 명이면 가장자리에 먼저 닿는 사람에 맞춰 다 같이 멈춘다", () => {
  expect(clampOffset(Object.values(three), { x: 9, y: -9 })).toEqual({ x: 4, y: -2 });
});
