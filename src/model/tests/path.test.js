import { expect, test } from "vitest";
import { stage, path } from "./fixtures.js";
import { finishPath, displayPath, pointAlong, trimEnd, isBackstage, isBehind, backstageRoute, moveLength, keepEnd } from "../path.js";

test("막대 길이는 무대를 건너는 만큼", () => {
  expect(moveLength(path([-6, 4], [6, 4]), stage)).toBe(4);
  expect(moveLength(path([0, 0], [1, 0]), stage)).toBe(1.1);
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
