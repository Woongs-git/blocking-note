// 대본 칸의 폭(픽셀)과, 숨겼는지
import { clamp } from "./stage.js";

export const PANEL = { start: 320, min: 170, stage: 480 }; // stage는 무대에 꼭 남겨 둘 폭

export const panelWidth = (width, windowWidth) => clamp(width, PANEL.min, Math.max(PANEL.min, windowWidth - PANEL.stage));

export function readPanel(text) {
  try {
    const { width, hidden } = JSON.parse(text);
    return { width: Number.isFinite(width) ? width : PANEL.start, hidden: hidden === true };
  } catch {
    return { width: PANEL.start, hidden: false };
  }
}

// 아래 막대 칸. min은 시간 띠(26)와 스크롤 막대만 남는 높이, writing은 적는 칸의 높이, unit은 시간 1을 몇 픽셀로 그릴지, rest는 막대 칸 말고 다른 것에 남겨 둘 높이
export const FLOW = { min: 42, writing: 50, rest: 420, unit: 70, units: [2, 3, 4, 6, 9, 13, 18, 25, 35, 50, 70, 100, 140, 200] };

export const flowHeight = (height, windowHeight) => clamp(height, FLOW.min, Math.max(FLOW.min, windowHeight - FLOW.rest));

// 적는 칸과 막대 칸을 묶은 높이가 total이 되게 끌었을 때. 적는 칸이 반도 안 남으면 접는다
export const dragFlow = (total, windowHeight) => ({
  height: flowHeight(total - FLOW.writing, windowHeight),
  folded: total < FLOW.min + FLOW.writing / 2,
});

// by는 -1(짧게)이나 1(길게)
export const changeUnit = (unit, by) => FLOW.units[clamp(FLOW.units.indexOf(unit) + by, 0, FLOW.units.length - 1)];

// 장 전체(total)가 width픽셀에 들어오는 가장 긴 막대 길이
export function fitUnit(total, width) {
  if (total === 0) return FLOW.unit;
  return FLOW.units.findLast((unit) => unit * total <= width) ?? FLOW.units[0];
}

const READABLE = 18; // 막대의 글자를 읽을 수 있는 가장 짧은 길이
// 다른 장으로 갈 때의 막대 길이. 긴 노래를 보느라 너무 짧아져 있으면, 그 장에 맞게 늘인다
export const unitFor = (unit, total, width) => (unit < READABLE ? Math.max(unit, fitUnit(total, width)) : unit);

export function readFlow(text) {
  try {
    const { height, unit, hidden, folded } = JSON.parse(text);
    return { height: Number.isFinite(height) ? height : null, unit: FLOW.units.includes(unit) ? unit : FLOW.unit, hidden: hidden === true, folded: folded === true };
  } catch {
    return { height: null, unit: FLOW.unit, hidden: false, folded: false }; // height가 null이면 창 높이의 4분의 1
  }
}

// 버튼들의 세로 위치를 받아, 첫 줄에 몇 개가 들어갔는지 센다
export function firstRow(tops) {
  const next = tops.findIndex((top) => top > tops[0]);
  return next === -1 ? tops.length : next;
}
