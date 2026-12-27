import { expect, test } from "vitest";
import { FLOW, PANEL, changeUnit, fitUnit, unitFor, dragFlow, flowHeight, panelWidth, readFlow, readPanel, firstRow } from "../panel.js";

test("대본 칸은 버튼이 들어갈 만큼은 넓고, 무대가 보일 만큼만 넓어진다", () => {
  expect(panelWidth(400, 1280)).toBe(400);
  expect(panelWidth(180, 1280)).toBe(180); // 좁게 두고 무대를 넓게 쓸 수 있다
  expect(panelWidth(50, 1280)).toBe(PANEL.min);
  expect(panelWidth(2000, 1280)).toBe(1280 - PANEL.stage);
  expect(panelWidth(400, 500)).toBe(PANEL.min); // 창이 아주 좁아도 뒤집히지 않는다
});

test("기억한 폭이 없거나 이상하면 처음 폭으로 연다", () => {
  const start = { width: PANEL.start, hidden: false };
  expect(readPanel(null)).toEqual(start);
  expect(readPanel("깨진 글")).toEqual(start);
  expect(readPanel('{"width":"넓게"}')).toEqual(start);
  expect(readPanel('{"width":450,"hidden":true}')).toEqual({ width: 450, hidden: true });
});

test("막대 칸은 시간 띠만 남을 때까지 줄고, 무대가 보일 만큼만 커진다", () => {
  expect(flowHeight(250, 900)).toBe(250);
  expect(flowHeight(45, 900)).toBe(45);
  expect(flowHeight(10, 900)).toBe(FLOW.min);
  expect(flowHeight(2000, 900)).toBe(900 - FLOW.rest);
  expect(flowHeight(300, 300)).toBe(FLOW.min); // 창이 아주 낮아도 뒤집히지 않는다
});

test("막대 길이는 줄였다 늘리면 제자리로 오고, 끝에서는 더 바뀌지 않는다", () => {
  expect(changeUnit(changeUnit(70, -1), 1)).toBe(70);
  expect(changeUnit(FLOW.units[0], -1)).toBe(FLOW.units[0]);
  expect(changeUnit(FLOW.units.at(-1), 1)).toBe(FLOW.units.at(-1));
});

test("기억한 막대 칸이 없거나 이상하면 처음 크기로 연다", () => {
  const start = { height: null, unit: 70, hidden: false, folded: false };
  for (const text of [null, "깨진 글", '{"height":"높게","unit":7}']) expect(readFlow(text)).toEqual(start);
  expect(readFlow('{"height":260,"unit":35}')).toEqual({ height: 260, unit: 35, hidden: false, folded: false }); // 숨기기가 생기기 전에 기억한 것
  expect(readFlow('{"height":260,"unit":35,"hidden":true}').hidden).toBe(true);
});

test("아래 칸을 끝까지 줄이면 적는 칸이 접히고, 올리면 다시 나온다", () => {
  const open = FLOW.min + FLOW.writing; // 적는 칸이 보이는 가장 낮은 높이
  expect(dragFlow(open + 100, 900)).toEqual({ height: FLOW.min + 100, folded: false });
  expect(dragFlow(open - 10, 900)).toEqual({ height: FLOW.min, folded: false }); // 조금 모자라면 아직 보인다
  expect(dragFlow(0, 900)).toEqual({ height: FLOW.min, folded: true });
  expect(dragFlow(open - 30, 900).folded).toBe(true); // 화살표 키 한 번(30)으로도 접히고
  expect(dragFlow(FLOW.min + 30, 900).folded).toBe(false); // 펴진다
});

test("첫 줄에 들어간 버튼의 수를 센다", () => {
  expect(firstRow([5, 5, 5])).toBe(3); // 모두 한 줄
  expect(firstRow([5, 5, 44, 44, 83])).toBe(2); // 세 줄로 넘어감
  expect(firstRow([])).toBe(0);
});

test("긴 노래도 막대 칸에 한 번에 들어오는 길이를 고른다", () => {
  const song = 230 * 1.3; // 3분 50초
  expect(fitUnit(song, 1170) * song).toBeLessThanOrEqual(1170);
  expect(fitUnit(20, 1170)).toBe(50); // 들어오는 것 가운데 가장 긴 것
  expect(fitUnit(308, 1150)).toBe(3);
  expect(fitUnit(99999, 1170)).toBe(FLOW.units[0]);
  expect(fitUnit(0, 1170)).toBe(FLOW.unit); // 아직 아무것도 없다
});

test("긴 노래를 보느라 짧아진 막대는, 노래가 없는 다른 장에 가면 읽을 만큼 길어진다", () => {
  expect(unitFor(3, 20, 1150)).toBe(50);
  expect(unitFor(3, 308, 1150)).toBe(3); // 그 장도 길면 그대로
  expect(unitFor(35, 20, 1150)).toBe(35); // 읽을 만하면 고른 길이를 건드리지 않는다
});
