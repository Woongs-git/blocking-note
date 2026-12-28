// 흐름 막대의 자리 계산. 무대는 모른다.
// 막대: t에 시작해서 d만큼 이어진다. type은 "move"(이동), "line"(대사, 지문, 음향·조명), "song"(노래)

export const EPS = 1e-6; // 소수 계산은 아주 조금 어긋날 수 있어서, 이만큼은 같은 때로 본다

export const endOf = (item) => item.t + item.d;
export const totalOf = (items) => Math.max(0, ...items.map(endOf));

// 막대에 함께 든 사람들. 지문과 음향·조명은 아무도 없다
export function membersOf(item) {
  if (item.memberIds) return item.memberIds;
  return item.personId ? [item.personId] : [];
}

// 막대로 움직이는 것들: 배역이거나, 대도구 하나(pieceId)
export const moversOf = (item) => (item.pieceId ? [item.pieceId] : membersOf(item));

export const overlaps = (item, from, to) => item.t < to - EPS && endOf(item) > from + EPS;

// 겹칠 수 없는 사이: 같은 사람(대도구)의 이동끼리, 대사끼리. 지문끼리, 음향·조명끼리도 같다
export const isRival = (a, b) => lanesOf(a).some((lane) => lanesOf(b).includes(lane));
// 막대가 차지하는 줄들. 같은 줄에서는 겹칠 수 없다
function lanesOf(item) {
  const movers = moversOf(item);
  return movers.length > 0 ? movers.map((id) => `${item.type} ${id}`) : [`${item.type}, ${item.kind}`];
}

// from과 그 뒤에 시작하는 막대를 모두 by만큼 민다
const shift = (items, from, by) => items.map((i) => (i.t >= from - EPS ? { ...i, t: i.t + by } : i));

// 앞에서부터 차례로 놓으면서, 겹칠 수 없는 막대가 있으면 그 끝으로 민다. 같은 때면 firstId가 먼저다
export function tidy(items, firstId) {
  const inOrder = [...items].sort((a, b) =>
    Math.abs(a.t - b.t) < EPS ? (b.id === firstId) - (a.id === firstId) : a.t - b.t,
  );
  const busyUntil = new Map(); // 줄 → 그 줄이 비는 때
  return inOrder.map((item) => {
    const lanes = lanesOf(item);
    const placed = { ...item, t: Math.max(item.t, ...lanes.map((lane) => busyUntil.get(lane) ?? 0)) };
    for (const lane of lanes) busyUntil.set(lane, Math.max(busyUntil.get(lane) ?? 0, endOf(placed)));
    return placed;
  });
}

// 이 막대들과, 시간이 겹치는 막대들까지 모두 끝나는 때
function endTogether(items, ids) {
  const mine = items.filter((i) => ids.includes(i.id));
  const from = Math.min(...mine.map((i) => i.t));
  const to = Math.max(...mine.map(endOf));
  return Math.max(to, ...items.filter((i) => i.type !== "song" && overlaps(i, from, to)).map(endOf)); // 노래는 길어서 끝까지 기다리지 않는다
}

// at이 막대의 한가운데면 그 끝으로 옮긴다. 옮긴 곳도 한가운데면 또 옮긴다
function afterRunning(items, at) {
  const running = items.find((i) => i.t < at - EPS && endOf(i) > at + EPS);
  return running ? afterRunning(items, endOf(running)) : at;
}

// "지금"(at)에 새 막대들을 넣는다. 새 막대들은 모두 동시에 시작한다
export function insertItems(items, added, at) {
  const rivals = items.filter((i) => added.some((a) => isRival(a, i)));
  const start = afterRunning(rivals, at);
  const end = start + Math.max(...added.map((a) => a.d));

  let moved = items;
  const hits = rivals.filter((i) => overlaps(i, start, end));
  if (hits.length > 0) {
    const from = Math.min(...hits.map((i) => i.t));
    moved = shift(items, from, end - from); // 자기 막대와 부딪히면, 부딪힌 막대부터 뒤를 모두 민다
  } else if (!items.some((i) => overlaps(i, start, start + 0.01))) {
    // 빈 시간에 넣는 중이면, 다음 막대까지 모자란 만큼만 민다
    const next = Math.min(...items.filter((i) => i.t > start).map((i) => i.t));
    if (next < end) moved = shift(items, next, end - next);
  }
  const result = tidy([...moved, ...added.map((a) => ({ ...a, t: start }))]);
  return { items: result, now: endTogether(result, added.map((a) => a.id)) };
}

// 길을 그린 직후에 적은 대사가 시작할 때. 말하는 사람들(ids)이 방금 그린 길로 함께 출발했으면 출발하는 때, 아니면 "지금"
// before: 길을 그리기 전의 막대들. 밀리기만 한 이동은 길(path)이 그대로라서 방금 그린 것과 구분된다
export function talkTime(before, items, ids, now) {
  const drawn = items.filter((i) => i.type === "move" && !before.some((b) => b.path === i.path));
  const [first, ...rest] = ids.map((id) => drawn.find((i) => membersOf(i).includes(id))?.t);
  if (first === undefined || first > now || rest.some((t) => t !== first)) return now;
  const isTalking = items.some((i) => i.type === "line" && membersOf(i).some((id) => ids.includes(id)) && overlaps(i, first, now));
  return isTalking ? now : first;
}

// 길이가 바뀐 막대로 갈아 끼우고, 뒤의 막대도 그만큼 옮긴다
export function replaceItems(items, changed) {
  const ids = changed.map((c) => c.id);
  const old = items.filter((i) => ids.includes(i.id));
  const [from, to] = [Math.min(...old.map((i) => i.t)), Math.max(...old.map(endOf))];
  // 함께 하던 막대는 바꾸기 전에 한 번만 고른다. 대사는 대사끼리만 본다. 긴 이동과 함께여도 다음 대사는 밀려야 한다
  const onlyLines = changed.every((c) => c.type === "line");
  const together = items
    .filter((i) => ids.includes(i.id) || (overlaps(i, from, to) && (!onlyLines || i.type === "line")))
    .map((i) => i.id);
  const lastEnd = (list) => Math.max(...list.filter((i) => together.includes(i.id)).map(endOf));

  const swapped = items.map((i) => changed.find((c) => c.id === i.id) ?? i);
  const before = lastEnd(items);
  const isAfter = (i) => !together.includes(i.id) && i.t >= before - EPS;
  const [after, stay] = [swapped.filter(isAfter), swapped.filter((i) => !isAfter(i))];
  // 뒤를 당길 때는 겹칠 수 없는 막대에 닿기 전까지만 당긴다. 하나만 밀려나서 대사와 이동이 떨어지지 않게
  const limits = after.flatMap((i) => stay.filter((s) => isRival(s, i)).map((s) => endOf(s) - i.t));
  const wanted = lastEnd(swapped) - before;
  const by = wanted < 0 ? Math.max(wanted, ...limits) : wanted;
  const result = tidy(swapped.map((i) => (isAfter(i) ? { ...i, t: i.t + by } : i)));
  return { items: result, now: endTogether(result, ids) };
}

// 고른 막대와 같은 때에 시작하는, 고른 사람 각자의 이동. 한 명이라도 없으면 null(새로 넣기)
export function redrawTargets(items, ids, pickedId) {
  const picked = items.find((i) => i.id === pickedId);
  if (!picked) return null;
  const found = ids.map((id) => items.find((i) => i.type === "move" && i.personId === id && Math.abs(i.t - picked.t) < EPS));
  return found.every(Boolean) ? found : null;
}

// 짧은 대사는 말하는 만큼(1초에 여섯 글자쯤). 5를 넘는 긴 대사는 넘는 만큼의 5분의 1만 늘린다
// 동선을 보려는 것이라, 긴 대사를 다 기다리면 너무 느리다
export function lineLength(text) {
  const spoken = Math.max(1.3, text.length * 0.2 + 0.5);
  return spoken <= 5 ? spoken : 5 + (spoken - 5) / 5;
}

const PLAY_SPEED = 1.3; // 1초에 가는 만큼
export const secondsAt = (t) => t / PLAY_SPEED;
export const timeAtSecond = (seconds) => seconds * PLAY_SPEED;

// 빠르기마다 화면에 보여 줄 안내 글
export function speedText(speed) {
  return speed === 1 ? "재생 중" : `${speed}배속 재생 중`;
}

// 빠르기 버튼을 누를 때마다 다음 빠르기로 간다. 끝까지 갔으면 처음(1)으로 돌아온다
const SPEEDS = [1, 2, 3, 4, 0.5];
export const nextSpeed = (speed) => SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];

// speed: 0.5는 절반, 1은 보통, 2~4는 그만큼 빠르게
export function playTime(from, elapsedMs, total, speed = 1) {
  const now = from + (elapsedMs / 1000) * PLAY_SPEED * speed;
  return now >= total ? { now: total, done: true } : { now, done: false };
}

// "다음"과 "이전"이 멈추는 곳: 막대가 시작하는 때들과 맨 끝
const stopsOf = (items) => [...new Set([...items.map((i) => i.t), totalOf(items)])].sort((a, b) => a - b);
const NEAR = 0.05; // 이만큼 가까우면 이미 거기 있는 것으로 본다
export const stopAfter = (items, now) => stopsOf(items).find((t) => t > now + NEAR) ?? null;
export const stopBefore = (items, now) => stopsOf(items).findLast((t) => t < now - NEAR) ?? null;

// 막대가 하나도 없는 빈 시간을 찾는다
export function gapsOf(items) {
  const gaps = [];
  let busyUntil = 0;
  for (const item of [...items].sort((a, b) => a.t - b.t)) {
    if (item.t > busyUntil + 0.01) gaps.push({ from: busyUntil, to: item.t });
    busyUntil = Math.max(busyUntil, endOf(item));
  }
  return gaps;
}

// from부터 to까지에 생긴 빈틈만 메운다. 원래 있던 빈 시간은 남는다
function closeHole(items, from, to) {
  let result = items;
  for (const gap of gapsOf(items).reverse()) {
    const start = Math.max(from, gap.from);
    const end = Math.min(to, gap.to);
    if (end > start + EPS) result = shift(result, end, start - end);
  }
  return result;
}

// ── 대사에 붙은 길 ──

// now에 시작하는 대사에서 movers가 움직이려 할 때: old는 다시 그릴 이동, at은 출발할 수 있는 때
export function movesAtLine(items, movers, now) {
  const moves = items.filter((i) => i.type === "move" && moversOf(i).some((id) => movers.includes(id)));
  const old = moves.filter((i) => Math.abs(i.t - now) < EPS && moversOf(i).every((id) => movers.includes(id)));
  const busy = moves.filter((i) => !old.includes(i) && i.t < now + EPS && endOf(i) > now + EPS);
  return { old, at: Math.max(now, ...busy.map(endOf)) };
}

// 다시 그린 이동(added)에, 같은 이들이 움직이던 옛 이동(old)의 이름표(id)와 메모를 이어 붙인다
export function reuseOld(added, old) {
  const key = (item) => [...moversOf(item)].sort().join();
  return added.map((item) => {
    const before = old.find((o) => key(o) === key(item));
    return before ? { ...item, id: before.id, memo: before.memo } : item;
  });
}

// old를 빼고 added를 넣는다. 대사의 때는 그대로이고, 부딪힌 이동부터 밀린다. 짧아졌으면 생긴 빈틈을 메운다
export function insertAtLine(items, old, added, at) {
  const { items: result } = insertItems(items.filter((i) => !old.includes(i)), added, at);
  if (old.length === 0) return result;
  const ids = added.map((a) => a.id);
  const newEnd = Math.max(...result.filter((i) => ids.includes(i.id)).map(endOf));
  return closeHole(result, newEnd, Math.max(...old.map(endOf)));
}

// t가 대사(지문, 음향·조명도)가 시작하는 때인지
export const isLineStart = (items, t) => items.some((i) => i.type === "line" && Math.abs(i.t - t) < EPS);

// line과 함께 하는 같은 말. 말하는 사람들이 people과 똑같을 때만 찾는다
export function sameWords(items, line, people) {
  const found = items.filter(
    (i) => i.type === "line" && Math.abs(i.t - line.t) < EPS && i.text === line.text && membersOf(i).every((id) => people.includes(id)),
  );
  const speakers = found.flatMap(membersOf);
  return found.includes(line) && speakers.length === people.length ? found : [];
}

const SHORTEST = 0.5;
// 막대의 길이를 바꾼다. 이동은 길은 그대로이고 빠르기만 달라진다
export function resizeItem(items, id, length) {
  const item = items.find((i) => i.id === id);
  const d = Math.max(SHORTEST, length);
  const sameStart = items.filter((i) => i.type === "line" && Math.abs(i.t - item.t) < EPS);
  if (item.type === "line") {
    const together = sameStart.filter((i) => i.text === item.text); // 다 같이 하는 같은 말
    return replaceItems(items, together.map((i) => ({ ...i, d }))).items;
  }
  if (sameStart.length > 0) return insertAtLine(items, [item], [{ ...item, d }], item.t);
  return replaceItems(items, [{ ...item, d }]).items;
}

export function removeItem(items, id) {
  const gone = items.find((i) => i.id === id);
  return tidy(closeHole(items.filter((i) => i !== gone), gone.t, endOf(gone)));
}

export function moveItem(items, id, t) {
  const item = items.find((i) => i.id === id);
  const oldEnd = endOf(item);
  // 다른 막대를 통째로 지나쳤으면 차례를 바꾼 것이다. 그때만 떠난 자리를 메우고, 아니면 빈 시간으로 남긴다
  const passed = items.some(
    (i) =>
      i !== item &&
      ((i.t >= oldEnd - EPS && t >= endOf(i) - EPS) || (endOf(i) <= item.t + EPS && t <= i.t + EPS)),
  );
  let result = items.map((i) => (i === item ? { ...i, t } : i));
  if (passed) result = closeHole(result, item.t, oldEnd);
  result = tidy(result, id);
  return { items: result, now: result.find((i) => i.id === id).t };
}

// 여러 막대를 간격 그대로 by만큼 함께 옮긴다. 앞의 막대에 막히면 모두 거기서 멈추고, 뒤의 막대는 부딪힌 것만 비킨다
export function moveItems(items, ids, by) {
  const group = items.filter((i) => ids.includes(i.id));
  const others = items.filter((i) => !ids.includes(i.id)).sort((a, b) => a.t - b.t);
  const hits = (a, b) => isRival(a, b) && overlaps(a, b.t, endOf(b));

  // 원래 앞에 있던 같은 사람의 막대는 벽이다. 많이 끌어도 뛰어넘지 않는다
  const walls = group.flatMap((g) => others.filter((o) => o.t < g.t - EPS && isRival(o, g)).map((o) => endOf(o) - g.t));
  let shifted = Math.max(by, -Math.min(...group.map((i) => i.t)), ...walls);
  const moved = () => group.map((i) => ({ ...i, t: i.t + shifted }));
  const push = () => Math.max(0, ...moved().flatMap((m) => others.filter((o) => o.t < m.t - EPS && hits(o, m)).map((o) => endOf(o) - m.t)));
  for (let more = push(); more > 0; more = push()) shifted += more;

  const placed = moved();
  const stayed = [];
  for (const other of others) {
    let next = { ...other, t: Math.max(other.t, ...stayed.filter((s) => isRival(s, other)).map(endOf)) };
    for (let hit; (hit = placed.find((m) => hits(m, next))); ) next = { ...next, t: endOf(hit) };
    stayed.push(next);
  }
  return { items: [...placed, ...stayed].sort((a, b) => a.t - b.t), now: Math.min(...placed.map((i) => i.t)) };
}

// ── 노래가 나오는 동안 ── (노래와 대사가 섞인 장은 songs.js)

// 음악은 기다려 주지 않는다. 그래서 막대를 넣거나 지우거나 길이를 바꿔도, 겹칠 수 없는 막대(같은 사람)만 밀리고 나머지는 제 박자에 있다
const swap = (items, changed) => tidy(items.map((i) => changed.find((c) => c.id === i.id) ?? i));

function insertAnchored(items, added, at) {
  const start = afterRunning(items.filter((i) => added.some((a) => isRival(a, i))), at);
  const result = tidy([...added.map((a) => ({ ...a, t: start })), ...items]); // 같은 때면 앞에 적은 새 막대가 먼저다
  return { items: result, now: start + Math.max(...added.map((a) => a.d)) };
}

export const anchored = {
  insertItems: insertAnchored,
  insertAtLine: (items, old, added, at) => insertAnchored(items.filter((i) => !old.includes(i)), added, at).items,
  replaceItems(items, changed) {
    const result = swap(items, changed);
    const ids = changed.map((c) => c.id);
    return { items: result, now: Math.max(...result.filter((i) => ids.includes(i.id)).map(endOf)) };
  },
  resizeItem(items, id, length) {
    const item = items.find((i) => i.id === id);
    const d = Math.max(SHORTEST, length);
    const sameWord = (i) => item.type === "line" && i.type === "line" && Math.abs(i.t - item.t) < EPS && i.text === item.text;
    return swap(items, items.filter((i) => i === item || sameWord(i)).map((i) => ({ ...i, d })));
  },
  removeItem: (items, id) => items.filter((i) => i.id !== id),
  moveItem(items, id, t) {
    const result = tidy(items.map((i) => (i.id === id ? { ...i, t } : i)), id);
    return { items: result, now: result.find((i) => i.id === id).t };
  },
};

// 노래 밖. 앞이 길어지면 뒤도 함께 밀린다
export const flowing = { insertItems, insertAtLine, replaceItems, resizeItem, removeItem, moveItem };

const SNAP = 0.17;
// 가까운 막대의 시작이나 끝에 딱 붙인다. length가 있으면 옮기는 막대의 끝도 붙는다
export function snapTime(items, t, { skipId, length = 0, near = SNAP }) {
  let best = t;
  let nearest = near;
  for (const item of items.filter((i) => i.id !== skipId)) {
    for (const edge of [item.t, endOf(item)]) {
      for (const target of length ? [edge, edge - length] : [edge]) {
        if (Math.abs(target - t) < nearest) {
          nearest = Math.abs(target - t);
          best = target;
        }
      }
    }
  }
  return Math.max(0, best);
}
