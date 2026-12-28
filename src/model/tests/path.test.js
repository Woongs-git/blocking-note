import { expect, test } from "vitest";
import { stage, path } from "./fixtures.js";
import { finishPath, displayPath, pointAlong, trimEnd, isBackstage, isBehind, backstageRoute, moveLength, paceOf, keepEnd } from "../stage/path.js";

test("이동 막대의 길이는 걸은 거리와 빠르기로 정한다", () => {
  const far = path([-6, 4], [6, 4]); // 12m
  expect(moveLength(far)).toBeCloseTo(12); // 걷기: 1m에 한 칸(1초에 1.3m)
  expect(moveLength(far, "fast")).toBeCloseTo(7.8);
  expect(moveLength(far, "run")).toBeCloseTo(4);
  expect(moveLength(path([0, 0], [0.2, 0]))).toBe(0.5); // 아주 짧아도 누를 수 있는 길이
});

test("막대의 길이를 보고 빠르기를 알아낸다. 직접 맞춘 길이면 null이다", () => {
  const far = path([-6, 4], [6, 4]);
  for (const pace of ["walk", "fast", "run"]) expect(paceOf({ path: far, d: moveLength(far, pace) })).toBe(pace);
  expect(paceOf({ path: far, d: 12.1 })).toBe("walk"); // 길의 점을 반올림해서 조금 어긋난 것
  expect(paceOf({ path: far, d: 9 })).toBe(null);
  expect(paceOf(undefined)).toBe(null);
});

test("아주 짧은 이동도 고른 빠르기를 기억한다. 막대를 끌어 길이가 달라지면 잊는다", () => {
  const near = path([0, 0], [0.7, 0]);
  expect(paceOf({ path: near, d: moveLength(near, "run"), pace: "run" })).toBe("run");
  expect(paceOf({ path: near, d: 3, pace: "run" })).toBe(null);
});

test("손 떨림을 다듬어도 양 끝은 그대로다", () => {
  const done = finishPath(path([0, 0], [1, 1], [2, 0], [3, 1]));
  expect([done[0], done.at(-1)]).toEqual(path([0, 0], [3, 1]));
  expect(done[1].y).toBeLessThan(1);
});
test("거의 움직이지 않은 길은 만들지 않는다", () => {
  expect(finishPath(path([0, 0], [0.05, 0]))).toBe(null);
});
test("한 바퀴 돌아 제자리로 와도 길이다", () => {
  expect(finishPath(path([0, 0], [2, 0], [2, 2], [0, 0]))).not.toBe(null);
});
test("출발이 바뀌면 앞쪽을 당기고 도착은 그대로 둔다", () => {
  expect(displayPath(path([0, 0], [2, 0], [4, 0]), { x: 0, y: 2 }, stage)).toEqual(path([0, 2], [2, 1], [4, 0]));
});
test("길 위의 자리와 화살촉 자리", () => {
  expect(pointAlong(path([0, 0], [2, 0], [2, 2]), 0.75)).toEqual({ x: 2, y: 1 });
  expect(trimEnd(path([0, 0], [4, 0]), 1)).toEqual(path([0, 0], [3, 0]));
});
test("곧게 윙에서 윙으로 갈 때만 무대 뒤로 간 것이다", () => {
  expect(isBackstage(path([-7, 6], [7, 6]), stage)).toBe(true);
  expect(isBackstage(path([-7, 6], [0, 6], [7, 6]), stage)).toBe(false);
  expect(isBackstage(path([-7, 6], [5, 6]), stage)).toBe(false);
  expect(isBackstage(path([-7, 2], [0, 9]), stage)).toBe(true); // 윙에서 백스테이지로: 곧게 가면 무대를 가로지른다
  expect(isBackstage(path([-3, 9], [3, 9]), stage)).toBe(false); // 이미 뒤에 있으면 돌아갈 것이 없다
});
test("뒤로 도는 길은 윙을 따라 올라가 백스테이지를 지난다", () => {
  expect(backstageRoute(path([-7, 6], [7, 2]), stage)).toEqual(path([-7, 6], [-7, 9], [7, 9], [7, 2]));
  expect(backstageRoute(path([0, 9.5], [7, 2]), stage)).toEqual(path([0, 9.5], [7, 9], [7, 2]));
});
test("관객에게 안 보이는 길만 점선이다", () => {
  expect(isBehind(path([-7, 6], [-7, 9], [7, 9], [7, 2]), stage)).toBe(true);
  expect(isBehind(path([0, 9], [0, 5]), stage)).toBe(false); // 무대로 나온다
  expect(isBehind(path([-7, 6], [-7, 2]), stage)).toBe(false); // 윙 안에서만
});

test("자리가 달라진 뒤에 출발해도 누른 곳에 도착한다", () => {
  // (0,0)에서 오른쪽 4m로 그렸는데, 실제로는 (1,2)에서 출발하게 됐다
  const moved = keepEnd(path([0, 0], [2, 0], [4, 0]), { x: 0, y: 0 }, { x: 1, y: 2 });
  expect(moved).toEqual(path([0, 0], [1.5, -1], [3, -2]));
});
