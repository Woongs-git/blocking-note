// 길 = 지나간 점을 차례로 적은 배열. 마지막 점이 도착 자리다.
import { BACK, clampPoint } from "./stage.js";

const MIN_LENGTH = 0.1; // 이보다 짧으면 안 움직인 것으로 본다

export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const round = (n) => Math.round(n * 100) / 100;
const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function pathLength(path) {
  let sum = 0;
  for (let i = 1; i < path.length; i++) sum += distance(path[i - 1], path[i]);
  return sum;
}

// 이동의 빠르기. perMeter: 1m를 가는 동안 막대가 몇 칸인지. 1초가 1.3칸이라서 걷기는 1초에 1.3m다
export const PACES = {
  walk: { name: "걷기", perMeter: 1 },
  fast: { name: "빠른 걸음", perMeter: 0.65 }, // 1초에 2m
  run: { name: "뛰기", perMeter: 1 / 3 }, // 1초에 3.9m
};

// 이동 막대의 길이. pace가 null이면(직접 맞춘 빠르기) 걷기로 본다
export const moveLength = (path, pace) => Math.max(0.5, pathLength(path) * (PACES[pace] ?? PACES.walk).perMeter);

// 이동의 빠르기. 막대의 길이와 맞는 것을 찾고, 없으면(막대 끝을 끌어 직접 맞췄으면) null이다
// 아주 짧은 이동은 셋의 길이가 같아서, 골라 둔 것(move.pace)부터 본다. 길의 점을 반올림해서 길이가 조금 달라지므로 3%까지는 같은 것으로 본다
export function paceOf(move) {
  if (!move) return null;
  const fits = (pace) => PACES[pace] && Math.abs(moveLength(move.path, pace) - move.d) < move.d * 0.03;
  return [move.pace, ...Object.keys(PACES)].find(fits) ?? null;
}

// 손 떨림 다듬기: 가운데 점을 앞뒤 점과 섞는다. 양 끝은 건드리지 않는다.
function smooth(points) {
  return points.map((p, i) => {
    if (i === 0 || i === points.length - 1) return p;
    const before = points[i - 1];
    const after = points[i + 1];
    return { x: (before.x + p.x * 2 + after.x) / 4, y: (before.y + p.y * 2 + after.y) / 4 };
  });
}

// 다 그린 점들을 저장할 길로 만든다
export function finishPath(points) {
  let path = points;
  for (let n = 0; n < 3; n++) path = smooth(path);
  path = path.map((p) => ({ x: round(p.x), y: round(p.y) }));
  return pathLength(path) < MIN_LENGTH ? null : path;
}

// "움직인 만큼"을 적은 길을 그 사람이 선 자리에서 시작하는 길로 바꾼다
export const pathFrom = (spot, offsets) => offsets.map((o) => ({ x: round(spot.x + o.x), y: round(spot.y + o.y) }));

// 앞 동선이 바뀌어 출발 자리가 달라졌을 때, 길의 앞쪽을 당겨 잇는다. 도착은 그대로다.
export function displayPath(path, origin, stage) {
  const dx = origin.x - path[0].x;
  const dy = origin.y - path[0].y;
  const last = path.length - 1;
  return path.map((p, i) => {
    const pull = 1 - i / last; // 첫 점은 1(다 당김), 마지막 점은 0(그대로)
    return clampPoint({ x: p.x + dx * pull, y: p.y + dy * pull }, stage);
  });
}

// 출발에서 length만큼 걸어간 곳까지의 길
function walk(path, length) {
  const walked = [path[0]];
  let left = length;
  for (let i = 1; i < path.length; i++) {
    const step = distance(path[i - 1], path[i]);
    if (left <= step) {
      walked.push(step === 0 ? path[i] : between(path[i - 1], path[i], left / step));
      return walked;
    }
    walked.push(path[i]);
    left -= step;
  }
  return walked;
}

// 길의 앞부분. progress가 0.5면 절반까지
export const walkedPart = (path, progress) => walk(path, pathLength(path) * progress);
export const pointAlong = (path, progress) => walkedPart(path, progress).at(-1);

export function trimEnd(path, gap) {
  const length = pathLength(path);
  return length < gap * 1.4 ? path : walk(path, length - gap);
}

const isInWing = (p, stage) => Math.abs(p.x) > stage.width / 2 && p.y <= stage.depth;
const isOnStage = (p, stage) => Math.abs(p.x) <= stage.width / 2 && p.y <= stage.depth;

// 클릭으로(점 두 개) 관객에게 안 보이는 곳끼리 오가는데 곧게 가면 무대를 가로지를 때, 무대 뒤로 돌아간 것으로 본다
export function isBackstage(path, stage) {
  if (path.length !== 2 || path.some((p) => isOnStage(p, stage))) return false;
  const [from, to] = path;
  const edge = stage.width / 2;
  if (Math.min(from.x, to.x) < -edge && Math.max(from.x, to.x) > edge) return true; // 한쪽 윙에서 반대쪽 윙으로
  return Array.from({ length: 49 }, (_, i) => between(from, to, (i + 1) / 50)).some((p) => isOnStage(p, stage));
}

// 무대 뒤로 도는 길: 윙에 있는 끝은 윙을 따라 백스테이지까지 올라간 다음 건너간다
export function backstageRoute([from, to], stage) {
  const lane = stage.depth + BACK / 2;
  const corners = [from, to].filter((p) => isInWing(p, stage)).map((p) => ({ x: p.x, y: lane }));
  return [from, ...corners, to];
}

// 백스테이지를 지나고 무대에는 나오지 않는 길인지. 화면에서는 점선이다
export const isBehind = (path, stage) => path.some((p) => p.y > stage.depth) && !path.some((p) => isOnStage(p, stage));

// "움직인 만큼"으로 적은 길을 drawnAt에서 그렸는데 startsAt에서 출발하게 됐을 때, 그린 도착 자리에 닿도록 고친다
export function keepEnd(path, drawnAt, startsAt) {
  const last = path.length - 1;
  return path.map((p, i) => ({
    x: round(p.x + ((drawnAt.x - startsAt.x) * i) / last), // 첫 점은 그대로, 마지막 점은 모두 반영
    y: round(p.y + ((drawnAt.y - startsAt.y) * i) / last),
  }));
}
