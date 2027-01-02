// 공연 하나의 데이터. 모든 함수는 받은 값을 바꾸지 않고 새 값을 돌려준다.
import { pathOf, positionAt } from "../stage/act.js";
import { EPS, endOf, membersOf } from "../flow/flow.js";
import { keepEnd } from "../stage/path.js";
import { mixed } from "../music/songs.js";
import { clamp, clampPoint, freeSpot, isApart, resizePoint, wingsOf } from "../stage/stage.js";

const COLORS = ["#c94a2c", "#3f69b0", "#2f855a", "#8a4fae", "#a86a00", "#28808d", "#b23b72", "#5b6470"];
const GROUP_COLORS = ["#475063", "#7a5a10", "#5d4a8a", "#1f6b66"];

export function createShow({ id, actId, title, stage, staff }) {
  return {
    id,
    title: title.trim(),
    updatedAt: 0,
    stage,
    staff: cleanStaff(staff),
    people: [],
    groups: [],
    acts: [{ id: actId, starts: {}, setPieces: [], items: [] }],
  };
}

// 이름이 빈 칸은 저장하지 않는다
export function cleanStaff(staff) {
  return staff.map(({ role, name }) => ({ role: role.trim(), name: name.trim() })).filter((s) => s.name);
}

const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

// 잘못 적은 칸의 이름. 모두 맞으면 null
export function stageProblem(stage) {
  const { width, depth } = stage;
  const { left, right } = wingsOf(stage);
  if (!between(width, 3, 40)) return "width";
  if (!between(depth, 3, 30)) return "depth";
  if (!between(left, 1, 10)) return "wingLeft";
  if (!between(right, 1, 10)) return "wingRight";
  return null;
}

const mapValues = (object, fn) => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, fn(value)]));
const removeFrom = (act, items) => items.reduce((rest, item) => mixed.removeItem(rest, item.id), act.items);
const eachAct = (show, fn) => ({ ...show, acts: show.acts.map(fn) });

export const editAct = (show, actIndex, fn) => eachAct(show, (act, i) => (i === actIndex ? fn(act) : act));

// 무대 크기를 바꾸고, 놓여 있던 것을 모두 맞춰 옮긴다
export function resizeStage(show, stage) {
  const from = show.stage;
  const fit = (point) => ({ ...point, ...resizePoint(point, from, stage) });
  // 그룹의 길은 자리가 아니라 "움직인 만큼"이다. 한 명의 출발과 지나는 점을 각각 옮긴 다음, 그 차이를 새 길로 적는다
  const fitGroupPath = (act, item) => {
    const [spot] = pathOf(act, item, item.memberIds[0], from);
    const start = fit(spot);
    return item.path.map((o) => {
      const point = fit({ x: spot.x + o.x, y: spot.y + o.y });
      return { x: point.x - start.x, y: point.y - start.y };
    });
  };
  const fitItem = (act) => (item) => (item.type === "move" ? { ...item, path: item.memberIds ? fitGroupPath(act, item) : item.path.map(fit) } : item);
  const fitAct = (act) => ({
    ...act,
    starts: mapValues(act.starts, fit),
    setPieces: act.setPieces.map(fit),
    items: act.items.map(fitItem(act)),
  });
  return { ...eachAct(show, fitAct), stage };
}

// ── 배역 ──

// "민수, 앙상블 10명" → [{ name: "민수", count: 1 }, { name: "앙상블", count: 10 }]
export function parseNames(text) {
  const names = text.split(/[,，\n]/).map((name) => name.trim()).filter(Boolean);
  return names.map((name) => {
    const many = name.match(/^(.+?)\s*(\d+)\s*명$/);
    return many ? { name: many[1], count: clamp(Number(many[2]), 1, 40) } : { name, count: 1 };
  });
}

// 가장 덜 쓴 색. 지운 배역의 색부터 다시 쓴다
function rarest(colors, used) {
  const count = (color) => used.filter((one) => one.color === color).length;
  return colors.reduce((best, color) => (count(color) < count(best) ? color : best));
}

// added: [{ id, name }]
export function addPeople(show, added) {
  const already = show.people.length;
  const people = added.reduce((all, p) => [...all, { ...p, color: rarest(COLORS, all) }], show.people);
  // 장마다 서 있는 자리가 달라서, 빈자리도 장마다 찾는다
  const standIn = (act) => ({
    ...act,
    starts: added.reduce((starts, p, i) => ({ ...starts, [p.id]: freeSpot(Object.values(starts), already + i, show.stage) }), act.starts),
  });
  return { ...eachAct(show, standIn), people };
}

// 번호가 붙은 사람들을 줄지어 세우고 바로 그룹으로 묶는다
export function addEnsemble(show, { groupId, name, count }) {
  const color = rarest(GROUP_COLORS, show.groups);
  const numbers = Array.from({ length: count }, (_, i) => i + 1);
  const people = numbers.map((n) => ({ id: `${groupId}-${n}`, name: `${name} ${n}`, mark: String(n), color }));
  // 그룹 수만큼 아래로 내려 서 보고, 다른 사람과 겹치면 가장 덜 겹치는 높이를 고른다
  const lineUps = [0, 1, 2, 3].map((n) => rowsOnStage(count, show.stage, (show.groups.length + n) % 4));
  const standIn = (act) => {
    const taken = Object.values(act.starts);
    const clashes = (spots) => spots.filter((spot) => !taken.every((p) => isApart(p, spot))).length;
    const best = lineUps.reduce((a, b) => (clashes(b) < clashes(a) ? b : a));
    return { ...act, starts: { ...act.starts, ...Object.fromEntries(people.map((p, i) => [p.id, best[i]])) } };
  };
  return {
    ...eachAct(show, standIn),
    people: [...show.people, ...people],
    groups: [...show.groups, { id: groupId, name, color, memberIds: people.map((p) => p.id) }],
  };
}

function rowsOnStage(count, { width, depth }, groupsBefore) {
  const fitsInRow = Math.max(1, Math.floor((width - 1) / 1.2));
  const perRow = Math.min(count, fitsInRow, Math.max(5, Math.ceil(Math.sqrt(count * 2))));
  const rows = Math.ceil(count / perRow);
  const gapX = Math.min(1.2, (width - 1) / perRow);
  const gapY = Math.min(1.2, (depth - 1) / rows);
  const top = Math.max((rows - 1) * gapY + 0.5, depth - 0.8 - (groupsBefore * depth) / 4); // 그룹마다 조금씩 아래에서
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / perRow);
    const inThisRow = Math.min(perRow, count - row * perRow);
    return { x: ((i % perRow) - (inThisRow - 1) / 2) * gapX, y: top - row * gapY };
  });
}

export function setStarts(show, actIndex, positions) {
  return editAct(show, actIndex, (act) => ({ ...act, starts: { ...act.starts, ...positions } }));
}

export function renamePerson(show, id, name) {
  if (!name.trim()) return show;
  // 앙상블의 번호(mark)는 빼서, 점에 새 이름이 보이게 한다
  const rename = ({ mark, ...person }) => ({ ...person, name: name.trim() });
  return { ...show, people: show.people.map((p) => (p.id === id ? rename(p) : p)) };
}

export function removePerson(show, id) {
  const others = (ids) => ids.filter((other) => other !== id);

  function leaveAct(act) {
    const { [id]: gone, ...starts } = act.starts;
    const own = act.items.filter((i) => membersOf(i).length === 1 && membersOf(i)[0] === id);
    const items = removeFrom(act, own);
    return { ...act, starts, items: items.map((i) => (i.memberIds ? { ...i, memberIds: others(i.memberIds) } : i)) };
  }

  const left = {
    ...eachAct(show, leaveAct),
    people: show.people.filter((p) => p.id !== id),
    groups: show.groups.map((g) => ({ ...g, memberIds: others(g.memberIds) })),
  };
  // 한 명만 남은 그룹은 저절로 풀린다
  return ungroupSmall(left);
}

const ungroupSmall = (show) => show.groups.filter((g) => g.memberIds.length < 2).reduce((result, g) => ungroup(result, g.id), show);

// 이 사람들을 지우면 함께 사라질 막대. 모든 장에서 찾는다
export const ownItems = (show, ids) =>
  show.acts.flatMap((act) => act.items).filter((i) => membersOf(i).length > 0 && membersOf(i).every((id) => ids.includes(id)));

export const removePeople = (show, ids) => ungroupSmall(ids.reduce(removePerson, show));

// ── 장 ──

// 장이 끝났을 때 있는 자리. 없는 배역이나 대도구면 undefined
function endSpot(act, id, stage) {
  if (!act.starts[id] && !act.setPieces.some((p) => p.id === id)) return undefined;
  const { x, y } = positionAt(act, id, Infinity, stage);
  return { x, y };
}

// 새 장은 마지막 장이 끝난 자리와 그 대도구로 시작한다
export function addAct(show, id) {
  const last = show.acts.at(-1);
  const starts = Object.fromEntries(show.people.map((p) => [p.id, endSpot(last, p.id, show.stage)]));
  const setPieces = last.setPieces.map((p) => ({ ...p, ...endSpot(last, p.id, show.stage) }));
  return { ...show, acts: [...show.acts, { id, starts, setPieces, items: [] }] };
}

// 배역과 대도구마다 시작 자리를 다시 정한다. fn: (id, 지금 자리) → 새 자리. 그대로 둘 것은 undefined
function placeAll(act, fn) {
  const starts = Object.fromEntries(Object.entries(act.starts).map(([id, spot]) => [id, fn(id, spot) ?? spot]));
  return { ...act, starts, setPieces: act.setPieces.map((p) => ({ ...p, ...fn(p.id, p) })) };
}
const sameSpot = (a, b) => Boolean(a && b) && Math.hypot(a.x - b.x, a.y - b.y) < 0.01;

// 앞 장을 고쳐서(before → after) 끝난 자리가 바뀌면, 거기서 시작하던 다음 장도 따라온다
// 다음 장에서 직접 옮긴 것은 앞 장이 끝난 자리와 달라서 저절로 남는다
export function joinActs(before, after) {
  if (before.acts === after.acts) return after;
  const acts = [...after.acts];
  for (let i = 1; i < acts.length; i += 1) {
    const at = before.acts.findIndex((act) => act.id === acts[i].id);
    const old = before.acts[at - 1];
    if (old?.id !== acts[i - 1].id || old === acts[i - 1]) continue; // 앞 장이 다른 장이 됐거나, 그대로다
    acts[i] = placeAll(acts[i], (id, spot) => (sameSpot(spot, endSpot(old, id, before.stage)) ? endSpot(acts[i - 1], id, after.stage) : undefined));
  }
  return { ...after, acts };
}

// 이 장의 모두가 앞 장이 끝난 자리에서 시작하는지. 첫 장은 이을 것이 없다
export function isJoined(show, index) {
  const before = show.acts[index - 1];
  const fits = (id, spot) => { const end = before && endSpot(before, id, show.stage); return !end || sameSpot(end, spot); };
  const { starts, setPieces } = show.acts[index];
  return Object.entries(starts).every(([id, spot]) => fits(id, spot)) && setPieces.every((p) => fits(p.id, p));
}

// 이 장의 모두를 앞 장이 끝난 자리에 세운다
export const startFromBefore = (show, index) => editAct(show, index, (act) => placeAll(act, (id) => endSpot(show.acts[index - 1], id, show.stage)));

export function removeAct(show, index) {
  return show.acts.length === 1 ? show : { ...show, acts: show.acts.filter((_, i) => i !== index) };
}

// from번째 장을 빼서 to번째 자리에 넣는다
export function moveAct(show, from, to) {
  const acts = [...show.acts];
  acts.splice(to, 0, ...acts.splice(from, 1));
  return { ...show, acts };
}

// ── 그룹 ──

// 그룹은 두 명부터다
export function addGroup(show, { id, name, memberIds }) {
  if (memberIds.length < 2) return show;
  const color = rarest(GROUP_COLORS, show.groups);
  return { ...show, groups: [...show.groups, { id, name: name.trim(), color, memberIds }] };
}

const editGroup = (show, id, changes) => ({
  ...show,
  groups: show.groups.map((g) => (g.id === id ? { ...g, ...changes } : g)),
});

export const renameGroup = (show, id, name) => (name.trim() ? editGroup(show, id, { name: name.trim() }) : show);

// 이미 만든 막대는 만들 때의 사람들로 남는다
export const setMembers = (show, id, memberIds) => (memberIds.length < 2 ? show : editGroup(show, id, { memberIds }));

export const sameMembers = (a, b) => a.length === b.length && a.every((id) => b.includes(id));

// 고른 사람들과 구성원이 똑같은 그룹. 여러 개면 마지막에 누른 그룹(preferredId)
export function groupOf(show, selected, preferredId) {
  if (selected.length === 0) return null; // 빈 그룹과 짝이 되지 않게
  const matches = show.groups.filter((g) => sameMembers(g.memberIds, selected));
  return matches.find((g) => g.id === preferredId) ?? matches[0] ?? null;
}

// 그룹만 없애고 움직임은 남긴다. 그룹 막대를 사람마다의 막대로 나눈다
export function ungroup(show, groupId) {
  const split = (act) => (item) => {
    if (item.groupId !== groupId) return [item];
    const { groupId: _, memberIds, ...rest } = item;
    return memberIds.map((personId) => {
      const own = { ...rest, id: `${item.id}-${personId}`, personId };
      return item.type === "move" ? { ...own, path: pathOf(act, item, personId, show.stage) } : own;
    });
  };
  return {
    ...eachAct(show, (act) => ({ ...act, items: act.items.flatMap(split(act)) })),
    groups: show.groups.filter((g) => g.id !== groupId),
  };
}

// ── 대도구 ──

const editSetPieces = (show, actIndex, fn) => editAct(show, actIndex, (act) => ({ ...act, setPieces: fn(act.setPieces) }));

export function addSetPiece(show, actIndex, piece) {
  return editSetPieces(show, actIndex, (pieces) => [...pieces, { ...piece, ...clampPoint(piece, show.stage) }]);
}

export function updateSetPiece(show, actIndex, id, changes) {
  const update = (piece) => {
    const next = { ...piece, ...changes };
    return { ...next, ...clampPoint(next, show.stage) };
  };
  return editSetPieces(show, actIndex, (pieces) => pieces.map((p) => (p.id === id ? update(p) : p)));
}

const editPath = (act, fits, fn) => ({ ...act, items: act.items.map((i) => (fits(i) ? { ...i, path: fn(i.path) } : i)) });

// now에 보이는 대도구를 끌어서 spot에 놓는다. 아직 안 움직였으면 처음 자리를,
// 움직였으면(움직이는 중이면) 그 이동의 도착 자리를 바꾸고 도착한 때로 간다
export function placePiece(show, actIndex, id, spot, now) {
  const started = show.acts[actIndex].items.filter((i) => i.pieceId === id && i.t < now - EPS).sort((a, b) => a.t - b.t).at(-1);
  if (!started) return { show: updateSetPiece(show, actIndex, id, { x: spot.x, y: spot.y }), now };
  const end = clampPoint(spot, show.stage);
  const arrive = (act) => editPath(act, (i) => i.id === started.id, (path) => keepEnd(path, end, path.at(-1)));
  return { show: editAct(show, actIndex, arrive), now: endOf(started) };
}

// 크기나 방향을 바꾼다. 귀퉁이를 끌어 가운데가 by만큼 옮겨졌으면 길도 함께 옮긴다
export function reshapePiece(show, actIndex, id, changes, by = { x: 0, y: 0 }) {
  const shift = (p) => ({ x: p.x + by.x, y: p.y + by.y });
  const start = show.acts[actIndex].setPieces.find((p) => p.id === id);
  const moved = editAct(show, actIndex, (act) => editPath(act, (i) => i.pieceId === id, (path) => path.map(shift)));
  return updateSetPiece(moved, actIndex, id, { ...changes, ...shift(start) });
}

// 대도구와 그 이동을 함께 지운다
export function removeSetPiece(show, actIndex, id) {
  return editAct(show, actIndex, (act) => ({
    ...act,
    setPieces: act.setPieces.filter((p) => p.id !== id),
    items: removeFrom(act, act.items.filter((i) => i.pieceId === id)),
  }));
}
