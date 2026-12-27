// 무대 좌표(미터): x는 센터 0, 하수 −, 상수 + / y는 다운 끝 0, 업 끝이 무대 깊이
export const WING = 2; // 윙 폭의 처음 값. 공연마다 하수와 상수를 따로 적는다
export const BACK = 2; // 백스테이지의 깊이. 무대 안쪽 끝 뒤에 있고 양옆 윙과 이어진다

// 양쪽 윙의 폭. 하나만 적던 때의 공연에는 stage.wing이 있고, 그 전의 공연에는 아무것도 없다
export function wingsOf({ wing = WING, wingLeft = wing, wingRight = wing }) {
  return { left: wingLeft, right: wingRight };
}

// 하수 윙 끝(음수)과 상수 윙 끝의 x
function endsOf(stage) {
  const { left, right } = wingsOf(stage);
  return [-stage.width / 2 - left, stage.width / 2 + right];
}

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// back을 0으로 주면 백스테이지로는 나가지 않는다(백스테이지를 숨겼을 때)
export function clampPoint({ x, y }, stage, back = BACK) {
  return { x: clamp(x, ...endsOf(stage)), y: clamp(y, 0, stage.depth + back) };
}

// 여러 명을 같은 거리만큼 옮길 때, 가장 끝에 있는 사람이 넘어가지 않을 만큼만 남긴다
export function clampOffset(positions, offset, stage, back = BACK) {
  const xs = positions.map((p) => p.x);
  const ys = positions.map((p) => p.y);
  const [left, right] = endsOf(stage);
  return {
    x: clamp(offset.x, left - Math.min(...xs), right - Math.max(...xs)),
    y: clamp(offset.y, 0 - Math.min(...ys), Math.max(0, stage.depth + back - Math.max(...ys))),
  };
}

export function positionLabel({ x, y }, stage) {
  const side = x < 0 ? "하수" : "상수";
  const meters = Math.round(Math.abs(x));
  const across = meters === 0 ? "센터" : `${side} ${meters}`;
  if (y > stage.depth) return `무대 뒤 · ${across}`;
  if (Math.abs(x) > stage.width / 2) return `${side} 윙`;
  return `${across} · 업 ${Math.round(y)}`;
}

// 두 점을 마주 보는 꼭짓점으로 하는 네모 안에 있는 사람들
export function idsInBox(positions, a, b) {
  const inside = (p) =>
    p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
  return Object.keys(positions).filter((id) => inside(positions[id]));
}

// 새 배역이 설 자리. 양쪽 윙에 번갈아 서고, 16명이 넘으면 그 옆줄에 선다
const WING_ROWS = [8, 6, 4, 2, 7, 5, 3, 1];
const WING_LANES = [0, 0.3, -0.3]; // 윙 한가운데에서 윙 폭의 몇 배만큼 옆인지
const SPOTS = 2 * WING_ROWS.length * WING_LANES.length;
export function newPersonSpot(index, stage) {
  const row = WING_ROWS[Math.floor(index / 2) % WING_ROWS.length];
  const lane = WING_LANES[Math.floor(index / (2 * WING_ROWS.length)) % WING_LANES.length];
  const { left, right } = wingsOf(stage);
  const x = index % 2 === 0 ? -(stage.width + left) / 2 - lane * left : (stage.width + right) / 2 + lane * right;
  return { x, y: (row * stage.depth) / 10 };
}

const APART = 0.5; // 이만큼 떨어지면 두 사람이 따로 보인다(미터)
export const isApart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) >= APART;

// from번째 자리부터 보면서 비어 있는 첫 자리를 찾는다. 모두 찼으면 가장 덜 붙는 자리. taken: 이미 선 사람들의 자리
export function freeSpot(taken, from, stage) {
  const spots = Array.from({ length: SPOTS }, (_, i) => newPersonSpot((from + i) % SPOTS, stage));
  const room = (spot) => Math.min(...taken.map((p) => Math.hypot(p.x - spot.x, p.y - spot.y)));
  return spots.find((spot) => taken.every((p) => isApart(p, spot))) ?? spots.reduce((best, spot) => (room(spot) > room(best) ? spot : best));
}

// 무대 크기가 바뀔 때: 무대 위는 비율대로, 윙과 백스테이지는 무대 끝에서의 거리대로. 윙이 좁아지면 윙 끝까지만
export function resizePoint({ x, y }, from, to) {
  const far = Math.abs(x);
  const wing = wingsOf(to)[x < 0 ? "left" : "right"];
  const edge = from.width / 2;
  const newFar = far <= edge ? (far * to.width) / from.width : to.width / 2 + Math.min(far - edge, wing);
  return { x: Math.sign(x) * newFar, y: y <= from.depth ? (y * to.depth) / from.depth : to.depth + y - from.depth };
}

export const GRID_SIZES = [0.5, 1, 2, 3]; // 격자 한 칸(미터)
export const readGridSize = (saved) => GRID_SIZES.find((size) => String(size) === saved) ?? 1;

// 격자 줄이 놓일 자리(미터). 가로는 센터에서, 세로는 다운 끝에서 센다. 두 칸마다 조금 진하다
export function gridLines(stage, size) {
  const until = (end) => {
    const lines = [];
    for (let n = 1; n * size < end; n++) lines.push({ at: n * size, strong: n % 2 === 0 });
    return lines;
  };
  const right = until(stage.width / 2);
  const left = right.map((line) => ({ ...line, at: -line.at })).reverse();
  return { columns: [...left, ...right], rows: until(stage.depth) };
}

// 격자 숫자를 몇 미터마다 적을지. scale은 1미터가 그림에서 몇 칸인지. 숫자끼리 32칸은 떨어뜨린다
export function numberEvery(size, scale) {
  let every = Math.max(size, 1);
  while (every * scale < 32) every *= 2;
  return every;
}
