// 한 장에서, 어떤 순간에 누가(대도구도) 어디에 있는지 계산한다
import { EPS, endOf, moversOf } from "../flow/flow.js";
import { backstageRoute, displayPath, isBackstage, pointAlong, walkedPart } from "./path.js";
import { clampPoint, positionLabel } from "./stage.js";

// 장을 시작할 때 있는 자리. id는 배역이나 대도구의 이름표
const startOf = (act, id) => act.starts[id] ?? act.setPieces.find((p) => p.id === id);

const movesOf = (act, personId) =>
  act.items.filter((i) => i.type === "move" && moversOf(i).includes(personId)).sort((a, b) => a.t - b.t);

// spot에서 출발해 실제로 걷는 길. 그룹의 길은 "선 자리에서 얼마나"라서 자리에 더한다
// 무대 뒤로 도는 길은 저장하지 않고 여기서 만든다. 그래서 전에 적어 둔 이동도 돌아가는 길이 보인다
function walkFrom(spot, item, stage) {
  const path = item.memberIds
    ? item.path.map((o) => clampPoint({ x: spot.x + o.x, y: spot.y + o.y }, stage))
    : displayPath(item.path, spot, stage);
  // 대도구는 돌아가지 않는다. 윙에서 반대쪽 윙으로 곧게 가면 무대를 지나간다
  return !item.pieceId && isBackstage(path, stage) ? backstageRoute(path, stage) : path;
}

// 한 장에서 한 사람이 걷는 길을 차례로 [{ move, path }]. 재생 중에는 1초에 수천 번 물어서, 한 번 걸어 본 길은 기억해 둔다
// 장(act)은 고칠 때마다 새 객체가 되므로 옛 길이 남지 않는다. WeakMap은 안 쓰는 장을 저절로 잊는다
const remembered = new WeakMap(); // 장 → { stage, people: { 사람 id: 길들 } }
function walksOf(act, personId, stage) {
  let known = remembered.get(act);
  if (known?.stage !== stage) {
    known = { stage, people: new Map() };
    remembered.set(act, known);
  }
  if (!known.people.has(personId)) {
    let spot = startOf(act, personId);
    const walks = movesOf(act, personId).map((move) => {
      const path = walkFrom(spot, move, stage);
      spot = path.at(-1);
      return { move, path };
    });
    known.people.set(personId, walks);
  }
  return known.people.get(personId);
}

export function pathOf(act, item, personId, stage) {
  const walks = walksOf(act, personId, stage);
  const at = walks.findIndex(({ move }) => move.id === item.id);
  if (walks[at]?.move === item) return walks[at].path;
  const before = at === -1 ? walks.at(-1) : walks[at - 1];
  return walkFrom(before?.path.at(-1) ?? startOf(act, personId), item, stage);
}

// 이동이 어디서 어디로 가는지 { from, to }. 그룹은 사람마다 자리가 달라서 null
export function routeText(act, move, stage) {
  if (move.memberIds) return null;
  const path = pathOf(act, move, moversOf(move)[0], stage);
  return { from: positionLabel(path[0], stage), to: positionLabel(path.at(-1), stage) };
}

// 고른 사람이 이 장에서 걷는 길 모두. walked는 now까지 걸어온 부분이고, 아직 안 떠났으면 null
export function trailOf(act, personId, now, stage) {
  return walksOf(act, personId, stage).map(({ move, path }) => ({
    id: move.id,
    path,
    walked: move.t > now - EPS ? null : now >= endOf(move) - EPS ? path : walkedPart(path, (now - move.t) / move.d),
  }));
}

export function positionAt(act, personId, t, stage) {
  let spot = startOf(act, personId);
  for (const { move, path } of walksOf(act, personId, stage)) {
    if (move.t > t - EPS) break; // 아직 시작하지 않았다
    if (t < endOf(move) - EPS) return pointAlong(path, (t - move.t) / move.d);
    spot = path.at(-1);
  }
  return spot;
}
