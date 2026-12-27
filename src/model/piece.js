// 대도구의 모양과 크기. x, y는 가운데 자리, w는 가로, d는 깊이(모두 미터), angle은 시계 방향으로 돌린 각도
// 직접 그린 모양(free)의 points는 가운데가 0, 크기가 1인 점들이다. 그래서 w와 d만 바꿔도 모양이 함께 늘어난다
import { clamp, clampPoint } from "./stage.js";

export const MIN_SIZE = 0.1;
export const MAX_SIZE = 40;
const GRID = 0.5; // "0.5미터에 맞추기"의 간격
const TURN = 15;

const round = (n) => Math.round(n * 100) / 100 + 0; // + 0은 -0을 0으로 바꾼다
export const snapTo = (n) => Math.round(n / GRID) * GRID;
export const snapPoint = ({ x, y }, snap) => (snap ? { x: snapTo(x), y: snapTo(y) } : { x, y });
export const sizeText = ({ w, d }) => `${Math.round(w * 10) / 10} × ${Math.round(d * 10) / 10}m`;

// 크기를 적기 전에 저장한 대도구에는 자리와 이름만 있다
export const fullPiece = (piece) => ({ shape: "box", w: 1.5, d: 1, angle: 0, ...piece });

// 끌지 않고 누르기만 했을 때의 크기
export const readyPiece = (shape, { x, y }) => ({ shape, x: round(x), y: round(y), w: 2, d: shape === "box" ? 1 : 2, angle: 0 });

export function boxPiece(shape, from, to, snap) {
  const [a, b] = [snapPoint(from, snap), snapPoint(to, snap)];
  const size = (p, q) => round(Math.max(snap ? GRID : MIN_SIZE, Math.abs(p - q)));
  return { shape, x: round((a.x + b.x) / 2), y: round((a.y + b.y) / 2), w: size(a.x, b.x), d: size(a.y, b.y), angle: 0 };
}

export function outlinePiece(outline) {
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const [left, right, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const w = Math.max(MIN_SIZE, right - left);
  const d = Math.max(MIN_SIZE, top - bottom);
  const x = (left + right) / 2;
  const y = (bottom + top) / 2;
  const small = (n) => Math.round(n * 1000) / 1000 + 0;
  return {
    shape: "free", x: round(x), y: round(y), w: round(w), d: round(d), angle: 0,
    points: outline.map((p) => ({ x: small((p.x - x) / w), y: small((p.y - y) / d) })),
  };
}

// 잡은 귀퉁이를 point로 옮긴다. i는 상수 쪽이 1, j는 업 쪽이 1. 돌려 둔 것은 돌린 방향으로 잰다
export function resizePiece(piece, { i, j }, point, snap) {
  const turned = (piece.angle * Math.PI) / 180;
  const cos = Math.cos(turned);
  const sin = Math.sin(turned);
  const dx = point.x - piece.x;
  const dy = point.y - piece.y;

  function newSize(size, reach) {
    const wanted = size / 2 + reach;
    if (!snap) return clamp(wanted, MIN_SIZE, MAX_SIZE);
    // 거의 안 움직인 쪽은 그대로 둔다. 벽의 길이만 바꾸려다 두께까지 0.5미터가 되지 않게
    return Math.abs(wanted - size) < GRID / 2 ? size : clamp(snapTo(wanted), GRID, MAX_SIZE);
  }
  const w = newSize(piece.w, i * (dx * cos - dy * sin));
  const d = newSize(piece.d, j * (dx * sin + dy * cos));

  // 맞은편 귀퉁이가 제자리에 있도록 가운데를 옮긴다
  const mx = (i * (w - piece.w)) / 2;
  const my = (j * (d - piece.d)) / 2;
  return { x: round(piece.x + mx * cos + my * sin), y: round(piece.y - mx * sin + my * cos), w: round(w), d: round(d) };
}

// 돌리는 손잡이는 위쪽에 달린다. 무대 안쪽 끝에 있으면 도구 묶음에 가려지므로 아래쪽에 단다. reach는 손잡이가 나온 길이
export function isHandleBelow(piece, stage, reach) {
  return piece.y + Math.cos((piece.angle * Math.PI) / 180) * (piece.d / 2 + reach) > stage.depth;
}

// 이름을 적을 자리. 가운데에서 얼마나 떨어졌는지. 직접 그린 모양은 점들의 평균이라 선에 걸리지 않는다
export function labelSpot({ shape, points, w, d, angle }) {
  if (shape !== "free") return { x: 0, y: 0 };
  const mean = (key) => points.reduce((sum, p) => sum + p[key], 0) / points.length;
  const x = mean("x") * w;
  const y = mean("y") * d;
  const turned = (angle * Math.PI) / 180;
  return { x: round(x * Math.cos(turned) + y * Math.sin(turned)), y: round(y * Math.cos(turned) - x * Math.sin(turned)) };
}

// 가운데에서 point를 바라보는 방향. 손잡이가 아래쪽에 달려 있으면(below) 반대쪽을 본다
export function turnPiece(piece, point, below = false) {
  const side = below ? -1 : 1;
  const angle = (Math.atan2(side * (point.x - piece.x), side * (point.y - piece.y)) * 180) / Math.PI;
  return (Math.round(angle / TURN) * TURN + 360) % 360;
}

// 자리가 아니라 움직인 거리를 맞춘다. 가운데가 0.25에 있는 것도 가장자리가 격자에 붙어 있게
export function movePiece(piece, by, stage, snap, back) {
  const { x, y } = snapPoint(by, snap);
  const spot = clampPoint({ x: piece.x + x, y: piece.y + y }, stage, back);
  return { x: round(spot.x), y: round(spot.y) };
}

const isSize = (n) => Number.isFinite(n) && n > 0;
const isPoint = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y);
export function isShape(piece) {
  const { shape, w, d, angle, points } = fullPiece(piece);
  return ["box", "round", "free"].includes(shape) && isSize(w) && isSize(d) && Number.isFinite(angle) &&
    (shape !== "free" || (Array.isArray(points) && points.length >= 3 && points.every(isPoint)));
}
