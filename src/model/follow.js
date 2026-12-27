// 막대 칸이 "지금"을 따라가는 규칙. view: { left(넘긴 만큼), width(보이는 폭), label(이름 칸의 폭) }, x: "지금"의 자리
const EDGE = 60; // 오른쪽 끝에 닿기 조금 전에 미리 옮긴다

export const isInView = ({ left, width, label }, x) => x >= left + label && x <= left + width - EDGE;

// "지금"이 보이려면 얼마나 넘겨야 하는지. 이미 보이면 그대로, 아니면 "지금"이 가운데에 오게
export const leftFor = (view, x) => (isInView(view, x) ? view.left : x - view.width / 2);
