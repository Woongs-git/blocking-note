import { EPS, endOf, membersOf } from "./flow.js";

// 막대 칸이 "지금"을 따라가는 규칙. view: { left(넘긴 만큼), width(보이는 폭), label(이름 칸의 폭) }, x: "지금"의 자리
const EDGE = 60; // 오른쪽 끝에 닿기 조금 전에 미리 옮긴다

export const isInView = ({ left, width, label }, x) => x >= left + label && x <= left + width - EDGE;

// "지금"이 보이려면 얼마나 넘겨야 하는지. 이미 보이면 그대로, 아니면 "지금"이 가운데에 오게
export const leftFor = (view, x) => (isInView(view, x) ? view.left : x - view.width / 2);

// 지금 말하고 있는 대사. 겹치면 나중에 시작한 것
export const speechAt = (items, now) =>
  items.filter((i) => i.type === "line" && membersOf(i).length > 0 && i.t <= now + EPS && now < endOf(i) - EPS)
    .reduce((last, i) => (last && last.t > i.t ? last : i), undefined);

// 줄이 보이려면 위아래로 얼마나 넘겨야 하는지. rows: { top(넘긴 만큼), height(보이는 높이), ruler(늘 위에 있는 시간 띠의 높이) }
export function topFor({ top, height, ruler }, row) {
  if (height < ruler + row.height) return top; // 칸이 너무 낮으면 옮겨도 보이지 않는다
  if (row.top < top + ruler) return row.top - ruler;
  return Math.max(top, row.top + row.height - height);
}
