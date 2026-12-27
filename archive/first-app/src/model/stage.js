// 무대 좌표: x는 센터 0, 하수 −, 상수 + / y는 다운 끝 0, 업 끝 10
export const STAGE_X = 10; // 무대 끝
export const WING_X = 12; // 윙 끝
export const STAGE_Y = 10; // 업 끝

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function clampPoint({ x, y }, maxX = WING_X) {
  return { x: clamp(x, -maxX, maxX), y: clamp(y, 0, STAGE_Y) };
}

// 여러 명을 같은 거리만큼 옮길 때, 가장 끝에 있는 사람이 넘어가지 않을 만큼만 남긴다
export function clampOffset(positions, offset) {
  const xs = positions.map((p) => p.x);
  const ys = positions.map((p) => p.y);
  return {
    x: clamp(offset.x, -WING_X - Math.min(...xs), WING_X - Math.max(...xs)),
    y: clamp(offset.y, 0 - Math.min(...ys), STAGE_Y - Math.max(...ys)),
  };
}

export function positionLabel({ x, y }) {
  const side = x < 0 ? "하수" : "상수";
  if (Math.abs(x) > STAGE_X) return `${side} 윙`;
  const number = Math.round(Math.abs(x));
  return `${number === 0 ? "센터" : `${side} ${number}`} · 업 ${Math.round(y)}`;
}

// 두 점을 마주 보는 꼭짓점으로 하는 네모 안에 있는 사람들
export function idsInBox(positions, a, b) {
  const inside = (p) =>
    p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
  return Object.keys(positions).filter((id) => inside(positions[id]));
}
