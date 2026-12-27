// 길 = 지나간 점을 차례로 적은 배열. 마지막 점이 도착 자리다.
import { STAGE_X, clampPoint } from "./stage.js";

const MIN_LENGTH = 0.1; // 이보다 짧으면 안 움직인 것으로 본다

export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const round = (n) => Math.round(n * 100) / 100;
const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function pathLength(path) {
  let sum = 0;
  for (let i = 1; i < path.length; i++) sum += distance(path[i - 1], path[i]);
  return sum;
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

// offsets: 잡은 곳에서 얼마나 움직였는지 차례로 적은 것. 모두에게 같은 모양의 길을 준다.
export function pathsFrom(positions, offsets) {
  const paths = {};
  for (const [id, from] of Object.entries(positions)) {
    const path = finishPath(offsets.map((o) => ({ x: from.x + o.x, y: from.y + o.y })));
    if (path) paths[id] = path;
  }
  return paths;
}

// 앞 동선이 바뀌어 출발 자리가 달라졌을 때, 길의 앞쪽을 당겨 잇는다. 도착은 그대로다.
export function displayPath(path, origin) {
  const dx = origin.x - path[0].x;
  const dy = origin.y - path[0].y;
  const last = path.length - 1;
  return path.map((p, i) => {
    const pull = 1 - i / last; // 첫 점은 1(다 당김), 마지막 점은 0(그대로)
    return clampPoint({ x: p.x + dx * pull, y: p.y + dy * pull });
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

export const pointAlong = (path, progress) => walk(path, pathLength(path) * progress).at(-1);

export function trimEnd(path, gap) {
  const length = pathLength(path);
  return length < gap + 0.2 ? path : walk(path, length - gap);
}

// 클릭으로(점 두 개) 한쪽 윙에서 반대쪽 윙으로 가면 무대 뒤로 돌아간 것으로 본다
export function isBackstage(path) {
  if (path.length !== 2) return false;
  const [from, to] = path;
  return Math.min(from.x, to.x) < -STAGE_X && Math.max(from.x, to.x) > STAGE_X;
}
