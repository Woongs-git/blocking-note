import { expect, test } from "vitest";
import { FULL, fitView, homeView, moveView, rulerMarks, stageScale, viewSize, zoomAt, zoomToBox } from "../stage/camera.js";

const stage = { width: 12, depth: 8 }; // 1미터가 62.5칸, 전체 그림은 1280 x 650칸
const spot = (view, x, y) => ({ x: x * 62.5 * view.zoom - view.x, y: 500 - y * 62.5 * view.zoom - view.y }); // 화면에서 보이는 자리

test("처음에는 무대 전체가 보인다", () => {
  expect(viewSize(stage)).toEqual({ width: 1280, height: 650 });
  expect(stageScale({ width: 20, depth: 5, wingLeft: 1, wingRight: 10 })).toBe(30); // 센터를 한가운데 두고, 넓은 쪽 윙의 끝까지 보이게 작아진다
  expect(fitView(FULL, stage)).toEqual({ zoom: 1, x: -640, y: -70 });
});

test("확대해도 마우스가 가리키던 곳은 그 자리에 있다", () => {
  const before = fitView(FULL, stage);
  const pointed = spot(before, 2, 5);
  const after = zoomAt(before, 2, pointed, stage);
  expect(after.zoom).toBe(2);
  expect(spot(after, 2, 5).x).toBeCloseTo(pointed.x);
  expect(spot(after, 2, 5).y).toBeCloseTo(pointed.y);
});

test("1배보다 작아지거나 5배보다 커지지 않고, 다시 줄이면 전체로 돌아온다", () => {
  const big = zoomAt(FULL, 99, { x: 100, y: 100 }, stage);
  expect(big.zoom).toBe(5);
  expect(zoomAt(big, 0.1, { x: 900, y: 500 }, stage)).toEqual(fitView(FULL, stage));
});

test("옮겨도 무대 밖으로 벗어나지 않는다", () => {
  const zoomed = zoomAt(FULL, 2, { x: 640, y: 325 }, stage);
  expect(moveView(zoomed, { x: 30, y: -20 }, stage)).toEqual({ zoom: 2, x: zoomed.x + 30, y: zoomed.y - 20 });
  expect(moveView(zoomed, { x: 1e6, y: 1e6 }, stage)).toEqual({ zoom: 2, x: 640 + 500 - 1280, y: -70 }); // 상수 다운 끝
  expect(moveView(fitView(FULL, stage), { x: 50, y: 50 }, stage)).toEqual(fitView(FULL, stage)); // 전체가 보이면 옮길 곳이 없다
});

test("자의 숫자는 36픽셀보다 붙지 않고, 확대하면 촘촘해진다", () => {
  const numbers = (meter) => rulerMarks(0, 10, meter).filter((m) => m.big).map((m) => m.at);
  expect(numbers(40)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(numbers(20)).toEqual([0, 2, 4, 6, 8, 10]);
  expect(numbers(10)).toEqual([0, 5, 10]);
  expect(numbers(1)).toEqual([0, 10]); // 아주 넓은 무대도 10미터까지만 벌어진다
  expect(numbers(80).slice(0, 4)).toEqual([0, 0.5, 1, 1.5]);
});

test("자의 눈금은 보이는 범위 안에서 0을 기준으로 센다", () => {
  expect(rulerMarks(-1.2, 0.7, 40)).toEqual([
    { at: -1, big: true }, { at: -0.5, big: false }, { at: 0, big: true }, { at: 0.5, big: false },
  ]);
  expect(rulerMarks(0, 0.35, 100).map((m) => m.at)).toEqual([0, 0.1, 0.2, 0.3]); // 0.30000000000000004가 되지 않는다
});

test("네모로 감싸면 그 네모가 가운데에 꽉 차게 커진다", () => {
  const view = zoomToBox(FULL, { x: -160, y: 175, width: 320, height: 100 }, stage); // 가로가 전체의 4분의 1. 한가운데는 (0, 225)
  expect(view.zoom).toBe(4);
  expect(view.x + 640).toBeCloseTo(0);
  expect(view.y + 325).toBeCloseTo(500 - (500 - 225) * 4);
});

test("아주 작은 네모도 5배까지만 커지고, 이미 확대한 곳에서 또 감싸도 된다", () => {
  expect(zoomToBox(FULL, { x: 0, y: 200, width: 1, height: 1 }, stage).zoom).toBe(5);
  const twice = zoomAt(FULL, 2, { x: 640, y: 325 }, stage);
  expect(zoomToBox(twice, { x: twice.x, y: twice.y, width: 640, height: 325 }, stage).zoom).toBe(4);
});

test("기본 화면은 연기하는 무대가 칸 높이에 거의 꽉 찬다", () => {
  const seen = { ...stage, depth: 10 }; // 백스테이지 2미터를 켰다. 1미터가 50칸, 높이 650칸
  const home = homeView(stage, seen);
  const y = (depth) => 500 - depth * 50 * home.zoom - home.y;
  expect(home.zoom).toBeCloseTo(1.425);
  expect(y(8)).toBeCloseTo(30); // 업 끝 위에는 글자 자리만
  expect(y(0)).toBeCloseTo(600); // 다운 끝 아래에는 자의 자리만
  expect(fitView(home, seen)).toEqual(home); // 무대를 벗어난 자리가 아니다
  expect(zoomAt(home, 0.1, { x: 640, y: 325 }, seen)).toEqual(fitView(FULL, seen)); // 줄이면 백스테이지와 객석까지 보인다
});

test("넓은 무대는 양옆 윙이 잘리지 않을 만큼만 커진다", () => {
  const wide = { width: 30, depth: 8 };
  const home = homeView(wide, wide);
  const half = 640 / (stageScale(wide) * home.zoom); // 가운데에서 화면 끝까지 몇 미터인지
  expect(half).toBeCloseTo(17); // 무대 절반 15미터와 윙 2미터
});
