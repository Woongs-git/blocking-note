import { expect, test } from "vitest";
import { boxPiece, fullPiece, isHandleBelow, labelSpot, isShape, movePiece, outlinePiece, resizePiece, turnPiece } from "../stage/piece.js";
import { stage } from "./fixtures.js";

const at = (x, y) => ({ x, y });
const desk = { shape: "box", x: 0, y: 4, w: 2, d: 1, angle: 0 };

test("크기를 적기 전에 놓은 대도구는 기본 네모로 보인다", () => {
  expect(fullPiece({ id: "p", name: "나무", x: 1, y: 2 })).toEqual({ id: "p", name: "나무", x: 1, y: 2, shape: "box", w: 1.5, d: 1, angle: 0 });
  expect(fullPiece({ ...desk, shape: "round" }).shape).toBe("round");
});

test("끌어서 그린 두 귀퉁이가 크기와 가운데 자리가 된다. 0.5미터에 맞출 수 있다", () => {
  expect(boxPiece("box", at(-3.1, 6.2), at(0.1, 4.9), true)).toEqual({ shape: "box", x: -1.5, y: 5.5, w: 3, d: 1, angle: 0 });
  expect(boxPiece("round", at(0, 2), at(1.2, 3.4), false)).toEqual({ shape: "round", x: 0.6, y: 2.7, w: 1.2, d: 1.4, angle: 0 });
  expect(boxPiece("box", at(0, 2), at(3, 2.1), true).d).toBe(0.5); // 납작하게 그려도 사라지지 않는다
});

test("직접 그린 모양은 크기를 1로 줄인 점들로 적어서, 크기를 바꾸면 함께 늘어난다", () => {
  const piece = outlinePiece([at(-1, 2), at(3, 2), at(1, 6)]);
  expect(piece).toEqual({ shape: "free", x: 1, y: 4, w: 4, d: 4, angle: 0, points: [at(-0.5, -0.5), at(0.5, -0.5), at(0, 0.5)] });
});

test("귀퉁이를 끌면 맞은편 귀퉁이는 그대로 있다. 돌려 둔 것도 마찬가지다", () => {
  expect(resizePiece(desk, { i: 1, j: -1 }, at(2, 3), false)).toEqual({ x: 0.5, y: 3.75, w: 3, d: 1.5 }); // 상수·다운 귀퉁이
  // 오른쪽으로 90도 돌린 책상: 가로가 앞뒤 방향이 된다
  expect(resizePiece({ ...desk, angle: 90 }, { i: 1, j: 1 }, at(0.5, 2), false)).toEqual({ x: 0, y: 3.5, w: 3, d: 1 });
});

test("0.5미터에 맞출 때도 건드리지 않은 쪽의 얇은 두께는 지킨다", () => {
  const wall = { ...desk, d: 0.1 };
  expect(resizePiece(wall, { i: 1, j: 1 }, at(2.1, 4.05), true)).toEqual({ x: 0.5, y: 4, w: 3, d: 0.1 });
});

test("방향은 위의 손잡이를 끄는 쪽으로 15도씩 돈다", () => {
  expect(turnPiece(desk, at(0, 7))).toBe(0); // 업
  expect(turnPiece(desk, at(3, 4.1))).toBe(90); // 상수
  expect(turnPiece(desk, at(-3, 7))).toBe(315);
});

test("옮길 때는 움직인 거리를 0.5미터에 맞추고, 윙 밖으로 나가지 않는다", () => {
  expect(movePiece({ ...desk, x: 0.25 }, at(0.6, -0.2), stage, true)).toEqual({ x: 0.75, y: 4 });
  expect(movePiece(desk, at(99, 0), stage, false)).toEqual({ x: 8, y: 4 });
});

test("저장된 모양이 맞는지 가려낸다", () => {
  expect(isShape({})).toBe(true); // 크기를 적기 전의 대도구
  expect(isShape(desk)).toBe(true);
  expect(isShape({ ...desk, w: 0 })).toBe(false);
  expect(isShape({ ...desk, shape: "별" })).toBe(false);
  expect(isShape({ ...desk, shape: "free" })).toBe(false); // 점이 없다
  expect(isShape(outlinePiece([at(0, 0), at(1, 0), at(0, 1)]))).toBe(true);
});

test("무대 안쪽 끝에서는 돌리는 손잡이가 아래쪽에 달린다", () => {
  expect(isHandleBelow({ ...desk, y: 4 }, stage, 1)).toBe(false);
  expect(isHandleBelow({ ...desk, y: 7 }, stage, 1)).toBe(true);
  expect(turnPiece(desk, at(0, 1), true)).toBe(0); // 아래쪽 손잡이를 다운으로 끌면 그대로
});

test("이름은 모양의 한가운데에 적는다. 돌리면 따라 돈다", () => {
  expect(labelSpot(desk)).toEqual(at(0, 0));
  const corner = { ...desk, shape: "free", w: 3, d: 3, points: [at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5)] };
  expect(labelSpot(corner)).toEqual(at(0.5, -0.5)); // 상수·다운 쪽
  expect(labelSpot({ ...corner, angle: 90 })).toEqual(at(-0.5, -0.5)); // 하수·다운 쪽
});
