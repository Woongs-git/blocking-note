// 노래가 여러 개인 장의 규칙. 노래도 막대다: { id, type: "song", name, t, d }
// 다듬거나 나눈 노래에는 from(파일의 몇 초부터 트는지), full(파일의 길이, 초), file(파일의 이름표. 없으면 id)이 더 있다. 파일은 자르지 않는다
// 노래가 나오는 동안은 막대가 박자에 고정되고(anchored), 노래 사이의 대사는 앞이 길어지면 뒤가 밀린다(flowing)
import { EPS, anchored, endOf, flowing, isRival, secondsAt, tidy, timeAtSecond } from "./flow.js";

export const isSong = (item) => item.type === "song";
export const songsOf = (items) => items.filter(isSong).sort((a, b) => a.t - b.t);
export const songAt = (items, t) => items.find((i) => isSong(i) && i.t <= t + EPS && endOf(i) > t + EPS) ?? null;
// 지금 나오는 노래. 없으면 다음 노래, 다 끝났으면 마지막 노래
export const songNear = (items, t) => songsOf(items).find((song) => endOf(song) > t + EPS) ?? songsOf(items).at(-1);

const shiftFrom = (items, from, by) => items.map((i) => (i.t >= from - EPS ? { ...i, t: i.t + by } : i));

// 노래와, 노래가 나오는 동안 시작하는 막대들을 한 덩어리로 묶어 fn에 맡긴 다음 다시 푼다
// 묶지 않으면 앞의 대사가 길어질 때 노래만 밀리고 그 안의 이동은 남을 수 있다
function asBlocks(items, fn) {
  const songs = songsOf(items);
  if (songs.length === 0) return fn(items);
  const inside = new Map(songs.map((song) => [song.id, items.filter((i) => !isSong(i) && songAt(items, i.t) === song)]));
  const hidden = [...inside.values()].flat();
  const packed = items
    .filter((i) => !hidden.includes(i))
    .map((i) => (isSong(i) ? { ...i, d: Math.max(endOf(i), ...inside.get(i.id).map(endOf)) - i.t } : i));

  const result = fn(packed);
  // 더하고 빼면 소수가 아주 조금 모자랄 수 있다. 노래보다 앞이나 0보다 앞이 되지 않게 한다
  const unpacked = result.items.flatMap((i) => {
    const song = isSong(i) && songs.find((s) => s.id === i.id);
    return song ? [{ ...i, d: song.d }, ...inside.get(i.id).map((one) => ({ ...one, t: Math.max(i.t, one.t + i.t - song.t) }))] : [i];
  });
  return { ...result, items: tidy(unpacked) };
}

// 노래 안을 고친다. 노래 뒤에 있는 것은 부딪혔을 때만, 모두 함께 민다
function insideSong(items, song, fn) {
  const isAfter = (i) => i.t >= endOf(song) - EPS;
  const after = items.filter(isAfter);
  const result = fn(items.filter((i) => !isAfter(i)));
  const by = Math.max(0, ...after.flatMap((a) => result.items.filter((i) => isRival(i, a)).map((i) => endOf(i) - a.t)));
  return { ...result, items: [...result.items, ...after.map((i) => ({ ...i, t: i.t + by }))] };
}

// t에서 하는 일. 노래 안이면 anchored, 밖이면 flowing의 방법(way)으로 한다
function edit(items, t, fn) {
  const song = songAt(items, t);
  return song ? insideSong(items, song, (list) => fn(anchored, list)) : asBlocks(items, (list) => fn(flowing, list));
}
const editItems = (items, t, fn) => edit(items, t, (way, list) => ({ items: fn(way, list) })).items;
const find = (items, id) => items.find((i) => i.id === id);

// 노래의 끝이 newEnd로 바뀌면 뒤가 얼마나 옮겨 가야 하는지. 길어지면 길어진 만큼 밀고,
// 짧아지면 당기되 노래에 맞춰 둔 막대보다 앞으로는 가지 않는다
function tailShift(items, song, newEnd) {
  if (newEnd >= endOf(song)) return newEnd - endOf(song);
  const held = Math.max(0, ...items.filter((i) => i !== song && i.t < endOf(song) - EPS).map(endOf));
  return Math.max(newEnd, held) - Math.max(endOf(song), held);
}

function moveSong(items, song, t) {
  return asBlocks(items, (packed) => {
    const block = find(packed, song.id);
    const after = packed.filter((i) => i.t >= endOf(block) - EPS);
    const passed = after.some((i) => t >= endOf(i) - EPS); // 뒤의 것을 통째로 지나쳤으면 차례를 바꾼 것이다
    const by = passed ? 0 : Math.max(0, ...after.map((i) => t + block.d - i.t));
    return flowing.moveItem(shiftFrom(packed, endOf(block), by), song.id, t);
  });
}

function removeSong(items, song) {
  const by = tailShift(items, song, song.t);
  return shiftFrom(items.filter((i) => i !== song), endOf(song), by);
}

// at에서 앞의 대사나 노래가 끝나고 바로 다음 노래가 시작하는지. 거기 적는 대사는 다음 노래의 앞에 들어간다
function isBeforeSong(items, at) {
  const same = (t) => Math.abs(t - at) < EPS;
  const starts = (type) => items.some((i) => i.type === type && same(i.t));
  return starts("song") && !starts("line") && items.some((i) => i.type !== "move" && same(endOf(i)));
}

function insertBeforeSong(items, lines, at) {
  const d = Math.max(...lines.map((line) => line.d));
  return { items: tidy([...shiftFrom(items, at, d), ...lines.map((line) => ({ ...line, t: at }))]), now: at + d };
}

// 막대를 넣고 고치고 옮기는 방법. 노래가 없는 장에서는 flowing과 똑같다
export const mixed = {
  insertItems(items, added, at) {
    if (added.every((i) => i.type === "line") && isBeforeSong(items, at)) return insertBeforeSong(items, added, at);
    return edit(items, at, (way, list) => way.insertItems(list, added, at));
  },
  insertAtLine: (items, old, added, at) => editItems(items, old[0]?.t ?? at, (way, list) => way.insertAtLine(list, old, added, at)),
  replaceItems: (items, changed) => edit(items, find(items, changed[0].id).t, (way, list) => way.replaceItems(list, changed)),
  resizeItem: (items, id, length) => editItems(items, find(items, id).t, (way, list) => way.resizeItem(list, id, length)),
  removeItem(items, id) {
    const item = find(items, id);
    return isSong(item) ? removeSong(items, item) : editItems(items, item.t, (way, list) => way.removeItem(list, id));
  },
  moveItem(items, id, t) {
    const item = find(items, id);
    if (isSong(item)) return moveSong(items, item, t);
    if (songAt(items, item.t) || songAt(items, t)) return anchored.moveItem(items, id, t);
    return asBlocks(items, (list) => flowing.moveItem(list, id, t));
  },
};

export const linesAfter = (items, t) => items.some((i) => i.type === "line" && i.t >= startFor(items, t) - EPS);

// 새 노래가 시작할 수 있는 때. 다른 노래가 나오는 중이면 그 노래가 끝난 뒤다
export function startFor(items, t) {
  const playing = songAt(items, t);
  return playing ? startFor(items, endOf(playing)) : t;
}

// push면 뒤의 것을 모두 노래가 끝난 뒤로 보낸다. 아니면 뒤의 것은 노래와 함께 하고, 겹치는 다음 노래만 민다
export function addSong(items, song, at, push) {
  const t = startFor(items, at);
  const placed = { ...song, t };
  if (push) return [placed, ...shiftFrom(items, t, song.d)];
  const next = songsOf(items).find((s) => s.t >= t - EPS);
  const by = next ? Math.max(0, endOf(placed) - next.t) : 0;
  return [placed, ...(by > 0 ? shiftFrom(items, next.t, by) : items)];
}

// ── 다듬기와 자르기 ──

export const fileOf = (song) => song.file ?? song.id;
export const fullOf = (song) => song.full ?? secondsAt(song.d); // 다듬지 않은 노래는 막대가 곧 파일의 길이다
// 막대의 때(t)에 들리는 것이 파일의 몇 초인지
export const fileSecond = (song, t) => (song.from ?? 0) + secondsAt(t - song.t);
const SHORTEST = 0.5; // 이보다 짧은 노래 막대는 만들지 않는다

// 노래의 한쪽 끝(side: "start" | "end")을 t로 옮긴 모양. 남은 소리는 제때 그대로 들린다
export function trimmed(items, song, side, t) {
  const from = song.from ?? 0;
  const full = fullOf(song);
  if (side === "end") {
    const longest = timeAtSecond(full - from);
    return { ...song, from, full, d: Math.min(longest, Math.max(SHORTEST, t - song.t)) };
  }
  const before = songsOf(items).filter((s) => s.id !== song.id && s.t < song.t).map(endOf);
  const start = Math.min(endOf(song) - SHORTEST, Math.max(t, song.t - timeAtSecond(from), 0, ...before));
  return { ...song, t: start, d: endOf(song) - start, from: Math.max(0, fileSecond(song, start)), full };
}

// 뒤를 다듬으면 뒤에 있는 것이 따라온다. 앞을 다듬으면 떠난 자리는 빈 시간으로 남는다
export function trimSong(items, id, side, t) {
  const old = find(items, id);
  const song = trimmed(items, old, side, t);
  return shiftFrom(items, endOf(old), tailShift(items, old, endOf(song))).map((i) => (i.id === id ? song : i));
}

// 노래를 at에서 둘로 나눈다. 앞 조각이 이름표(id)를 지키고, 뒤 조각은 newId를 받는다. 끝에 너무 가까우면 null
export const canSplit = (song, at) => at >= song.t + SHORTEST - EPS && at <= endOf(song) - SHORTEST + EPS;
export function splitSong(items, id, at, newId) {
  const song = find(items, id);
  if (!canSplit(song, at)) return null;
  const whole = { ...song, from: song.from ?? 0, full: fullOf(song) };
  const right = { ...whole, id: newId, file: fileOf(song), t: at, d: endOf(song) - at, from: fileSecond(song, at) };
  return items.flatMap((i) => (i.id === id ? [{ ...whole, d: at - song.t }, right] : [i]));
}

// b가 a에 붙어 있고 소리도 이어지는지. 나눈 채로 두면 끊지 않고 이어서 튼다
export const isJoined = (a, b) => fileOf(a) === fileOf(b) && Math.abs(endOf(a) - b.t) < EPS && Math.abs(fileSecond(a, b.t) - fileSecond(b, b.t)) < EPS;

// 찾은 파일(seconds초)이 이 노래의 파일인지. 파일을 잘못 골랐다가 되돌리면 이름표는 같고 소리만 다르다
// 같은 노래도 파일마다 길이가 조금 달라서 2초나 5%까지는 봐준다
export function isRightFile(song, seconds) {
  const wanted = song.full ?? secondsAt(song.d);
  return Math.abs(wanted - seconds) <= Math.max(2, wanted * 0.05);
}

export const samePiece = (song) => (item) => isSong(item) && fileOf(item) === fileOf(song); // 같은 파일의 조각인지

// 없어진 파일을 다시 골랐다. name과 d는 새 파일의 이름과 길이. 박자와 구간 이름표, 파일의 이름표(file)는 그대로다
// file: 파일을 새 이름표로 넣었으면 그 이름표
// 다듬거나 나눈 노래는 그 모양을 지키고, 새 파일이 조금 짧으면 끝만 줄인다. 조각이 안 남을 만큼 짧으면 null
export function relinkSong(items, id, { name, d, file }) {
  const old = find(items, id);
  const changed = file && file !== fileOf(old) ? { name, file } : { name };
  if (old.full === undefined) return shiftFrom(items, endOf(old), tailShift(items, old, old.t + d)).map((i) => (i.id === id ? { ...i, ...changed, d } : i));
  const isPiece = samePiece(old);
  const full = secondsAt(d);
  const fitted = items.map((i) => (isPiece(i) ? { ...i, ...changed, full, d: Math.min(i.d, timeAtSecond(full - (i.from ?? 0))) } : i));
  return fitted.some((i) => isPiece(i) && i.d < SHORTEST - EPS) ? null : fitted;
}

// ── 구간 이름표 ── song.marks: [{ at(파일의 몇 초), name }]. 파일의 시간이라서 노래를 옮기거나 다듬어도 제 소리에 붙어 있다
const SAME_SPOT = 0.1; // 초. 이만큼 가까우면 같은 자리로 본다

// 막대에 보이는 이름표들. t는 막대의 때. 덜어 낸 곳의 이름표는 나오지 않는다
export const marksIn = (song) =>
  (song.marks ?? [])
    .map((mark) => ({ ...mark, t: song.t + timeAtSecond(mark.at - (song.from ?? 0)) }))
    .filter(({ t }) => t > song.t - EPS && t < endOf(song) - EPS)
    .sort((a, b) => a.t - b.t);
export const markAt = (song, t) => marksIn(song).find((mark) => Math.abs(mark.at - fileSecond(song, t)) < SAME_SPOT) ?? null;

// 파일의 at초에 이름표를 붙인다. 이미 있으면 이름을 바꾸고, 이름이 비었으면 없앤다
export function setMark(song, at, name) {
  const old = song.marks?.find((mark) => Math.abs(mark.at - at) < SAME_SPOT);
  const rest = (song.marks ?? []).filter((mark) => mark !== old);
  return { ...song, marks: name.trim() ? [...rest, { at: old?.at ?? at, name: name.trim() }] : rest };
}

// 장마다 노래가 하나이던 때(act.music)의 공연을 새 모양으로 옮긴다. 그때의 노래는 늘 맨 앞에서 시작했다
export function fillSongs(show) {
  const fill = ({ music, ...act }) =>
    music ? { ...act, items: [{ id: music.id, type: "song", name: music.name, t: 0, d: timeAtSecond(music.length) }, ...act.items] } : act;
  return { ...show, acts: show.acts.map(fill) };
}
