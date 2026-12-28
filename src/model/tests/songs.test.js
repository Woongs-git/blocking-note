import { expect, test } from "vitest";
import { line, move, showWith, times } from "./fixtures.js";
import { endOf, flowing, secondsAt, timeAtSecond } from "../flow/flow.js";
import { addSong, fileSecond, fillSongs, isJoined, linesAfter, marksIn, mixed, isRightFile, relinkSong, setMark, songAt, songNear, splitSong, trimSong } from "../music/songs.js";
import { lineLength } from "../flow/flow.js";
import { isReadable, loadShows, saveShow } from "../show/storage.js";

const song = (id, t, d) => ({ id, type: "song", name: `${id}.mp3`, t, d });
// 노래(0~10, 안에 이동 둘) → 대사(10~14) → 노래(14~24, 안에 이동 하나)
const scene = () => [
  song("s1", 0, 10), move("a1", "a", 1, 2), move("b1", "b", 6, 2),
  line("l1", "a", 10, 2), line("l2", "b", 12, 2),
  song("s2", 14, 10), move("a2", "a", 15, 2),
];

test("지금이 어느 노래 안인지 안다. 끝나는 순간은 노래 밖이다", () => {
  expect(songAt(scene(), 3).id).toBe("s1");
  expect(songAt(scene(), 10)).toBe(null);
  expect(songAt(scene(), 14).id).toBe("s2");
});

test("빠르기를 보여 줄 노래는 지금 나오는 노래다. 노래 사이면 다음 노래, 다 끝났으면 마지막 노래다", () => {
  expect(songNear(scene(), 3).id).toBe("s1");
  expect(songNear(scene(), 11).id).toBe("s2");
  expect(songNear(scene(), 24).id).toBe("s2");
  expect(songNear([], 0)).toBe(undefined);
});

test("노래 안에서 고치면 다른 막대는 제 박자에 있다", () => {
  const items = scene();
  const same = { s1: 0, b1: 6, l1: 10, l2: 12, s2: 14, a2: 15 };
  expect(times(mixed.resizeItem(items, "a1", 4))).toEqual({ ...same, a1: 1 });
  expect(times(mixed.removeItem(items, "a1"))).toEqual(same);
  expect(times(mixed.insertItems(items, [move("new", "b", 0, 2)], 2).items)).toEqual({ ...same, a1: 1, new: 2 });
});

test("노래 사이의 대사가 길어지면, 다음 노래와 그 안의 이동이 함께 밀린다", () => {
  const { items } = mixed.replaceItems(scene(), [line("l1", "a", 10, 5)]);
  expect(times(items)).toEqual({ s1: 0, a1: 1, b1: 6, l1: 10, l2: 15, s2: 17, a2: 18 });
});

test("노래 사이의 대사를 넣거나 지워도 다음 노래와 이동의 간격은 그대로다", () => {
  const added = mixed.insertItems(scene(), [line("new", "a", 0, 3)], 14 - 2).items;
  expect(times(added).a2 - times(added).s2).toBe(1);
  expect(times(mixed.removeItem(scene(), "l1"))).toEqual({ s1: 0, a1: 1, b1: 6, l2: 10, s2: 12, a2: 13 });
});

test("노래 안의 이동이 노래 뒤의 같은 사람 막대에 닿으면, 뒤의 것이 모두 함께 밀린다", () => {
  const items = [song("s1", 0, 10), move("a1", "a", 8, 2), move("a2", "a", 10, 2), line("l1", "b", 12, 1)];
  expect(times(mixed.resizeItem(items, "a1", 5))).toEqual({ s1: 0, a1: 8, a2: 13, l1: 15 });
});

test("노래와 겹친 막대를 고쳐도 지금이 노래 끝으로 뛰지 않는다", () => {
  const items = [move("a1", "a", 0, 3), move("b1", "b", 0, 3), song("s1", 2, 50)];
  expect(mixed.replaceItems(items, [move("a1", "a", 0, 4)]).now).toBeLessThan(5);
});

test("노래를 옮기면 그 안의 이동도 함께 간다. 뒤의 대사는 노래에 덮이지 않는다", () => {
  const { items } = mixed.moveItem(scene(), "s1", 3);
  expect(times(items)).toEqual({ s1: 3, a1: 4, b1: 9, l1: 13, l2: 15, s2: 17, a2: 18 });
});

test("노래를 앞으로 옮겨도 앞의 노래와 겹치지 않는다", () => {
  const items = [song("s1", 0, 10), song("s2", 15, 10), move("a2", "a", 16, 2)];
  expect(times(mixed.moveItem(items, "s2", 6).items)).toEqual({ s1: 0, s2: 10, a2: 11 });
});

test("노래 안팎으로 막대를 옮겨도 다른 막대는 그대로다", () => {
  const { l1, ...others } = times(mixed.moveItem(scene(), "l1", 4).items);
  expect(l1).toBe(4);
  expect(others).toEqual({ s1: 0, a1: 1, b1: 6, l2: 12, s2: 14, a2: 15 });
});

test("노래를 넣을 때 뒤의 것을 노래가 끝난 뒤로 보낼 수 있다", () => {
  const items = [line("l1", "a", 0, 2), line("l2", "b", 2, 2), move("b1", "b", 2, 1)];
  expect(times(addSong(items, song("new", 0, 20), 2, true))).toEqual({ l1: 0, new: 2, l2: 22, b1: 22 });
  expect(times(addSong(items, song("new", 0, 20), 2, false))).toEqual({ l1: 0, new: 2, l2: 2, b1: 2 });
});

test("다른 노래가 나오는 중이면 그 노래 뒤에 넣고, 다음 노래와 겹치면 다음 노래를 통째로 민다", () => {
  const result = times(addSong(scene(), song("new", 0, 6), 3, false));
  expect(result).toEqual({ s1: 0, a1: 1, b1: 6, new: 10, l1: 10, l2: 12, s2: 16, a2: 17 });
});

test("뒤에 대사가 있는지 안다", () => {
  expect(linesAfter(scene(), 3)).toBe(true);
  expect(linesAfter(scene(), 12.5)).toBe(false);
  expect(linesAfter([move("a1", "a", 5, 2)], 0)).toBe(false);
});

test("다른 파일로 바꾸면 길이가 달라진 만큼 뒤가 따라온다", () => {
  const longer = times(relinkSong(scene(), "s1", { name: "새 파일", d: 13 }));
  expect(longer).toEqual({ s1: 0, a1: 1, b1: 6, l1: 13, l2: 15, s2: 17, a2: 18 });
  // 짧아져도 노래에 맞춰 둔 이동(8에 끝남)보다 앞으로는 오지 않는다
  expect(times(relinkSong(scene(), "s1", { name: "새 파일", d: 5 })).l1).toBe(8);
});

test("노래를 빼면 그 안의 이동은 남고, 뒤의 빈 시간만 줄어든다", () => {
  expect(times(mixed.removeItem(scene(), "s1"))).toEqual({ a1: 1, b1: 6, l1: 8, l2: 10, s2: 12, a2: 13 });
});

test("노래가 없는 장은 전과 똑같다", () => {
  const items = [line("l1", "a", 0, 2), move("a1", "a", 1, 3), line("l2", "b", 2, 2), move("b1", "b", 5, 1)];
  expect(mixed.insertItems(items, [move("n", "a", 0, 2)], 2)).toEqual(flowing.insertItems(items, [move("n", "a", 0, 2)], 2));
  expect(mixed.moveItem(items, "l1", 5)).toEqual(flowing.moveItem(items, "l1", 5));
  expect(mixed.removeItem(items, "l2")).toEqual(flowing.removeItem(items, "l2"));
});

// ── 저장 ──
const box = () => {
  const data = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; }, data };
};

test("전에 넣은 노래(장마다 하나)를 열면 맨 앞에서 시작하는 노래가 된다", () => {
  const old = showWith([move("a1", "a", 1, 2)]);
  old.acts[0].music = { id: "file-1", name: "넘버", length: 230 };
  const storage = box();
  expect(saveShow(storage, old, 1)).toBe(true);
  const { shows, problem } = loadShows(storage, 2);
  expect(problem).toBe(null);
  const opened = fillSongs(shows[0]);
  expect(opened.acts[0]).not.toHaveProperty("music");
  expect(opened.acts[0].items[0]).toEqual({ id: "file-1", type: "song", name: "넘버", t: 0, d: 299 });
  expect(opened.acts[0].items[1]).toEqual(old.acts[0].items[0]);
  expect(fillSongs(opened)).toEqual(opened); // 두 번 해도 그대로다
});

test("노래가 여러 개인 공연을 저장했다 열어도 그대로다. 이름이 없는 노래는 저장하지 않는다", () => {
  const storage = box();
  expect(saveShow(storage, showWith(scene()), 1)).toBe(true);
  expect(loadShows(storage, 2).shows[0].acts[0].items).toEqual(scene());
  expect(saveShow(storage, showWith([{ ...song("s", 0, 5), name: undefined }]), 1)).toBe(false);
});

// ── 노래가 시작하는 바로 그때 ──
const touching = () => [song("s1", 0, 10), song("s2", 10, 10), move("a2", "a", 11, 2)];

test("붙어 있는 두 노래 사이에 대사를 적으면, 이어서 적어도 다음 노래 앞에 차례로 들어간다", () => {
  const first = mixed.insertItems(touching(), [line("l1", "a", 0, 2)], 10);
  expect(times(first.items)).toEqual({ s1: 0, l1: 10, s2: 12, a2: 13 });
  const second = mixed.insertItems(first.items, [line("l2", "b", 0, 3)], first.now);
  expect(times(second.items)).toEqual({ s1: 0, l1: 10, l2: 12, s2: 15, a2: 16 });
});

test("노래가 시작할 때 그린 이동은 노래와 함께 출발한다", () => {
  expect(times(mixed.insertItems(touching(), [move("b1", "b", 0, 2)], 10).items)).toEqual({ s1: 0, s2: 10, a2: 11, b1: 10 });
});

test("장이 노래로 시작하면, 맨 앞에 적은 가사는 노래와 함께 나온다", () => {
  expect(times(mixed.insertItems(touching(), [line("l1", "a", 0, 2)], 0).items)).toEqual({ s1: 0, l1: 0, s2: 10, a2: 11 });
});

test("노래 안에서 출발하던 이동을 노래 뒤로 다시 그려도 옛 이동이 남지 않는다", () => {
  const old = move("m", "a", 8, 1);
  const items = [song("s1", 0, 10), old, line("l1", "b", 8, 1), line("l2", "b", 10, 2)];
  const result = mixed.insertAtLine(items, [old], [move("m", "a", 0, 2)], 11);
  expect(result.filter((i) => i.id === "m").map((i) => i.t)).toEqual([11]);
});

// ── 다듬기와 자르기 ──
const byId = (items, id) => items.find((i) => i.id === id);

test("노래의 앞을 다듬으면 남은 소리와 그 안의 이동은 제때 그대로고, 다시 늘리면 돌아온다", () => {
  const cut = trimSong(scene(), "s1", "start", 2.6);
  expect(byId(cut, "s1")).toMatchObject({ t: 2.6, from: 2, full: secondsAt(10) });
  expect(endOf(byId(cut, "s1"))).toBeCloseTo(10);
  expect(fileSecond(byId(cut, "s1"), 6)).toBeCloseTo(secondsAt(6)); // 6에 들리던 소리가 그대로 6에 들린다
  expect(times(cut)).toMatchObject({ a1: 1, b1: 6, l1: 10, s2: 14 });
  const back = byId(trimSong(cut, "s1", "start", -3), "s1"); // 파일의 처음보다 앞은 없다
  expect(back.t).toBeCloseTo(0);
  expect(back.from).toBeCloseTo(0);
});

test("노래의 앞을 늘려도 앞 노래를 덮지 않고, 너무 짧게는 다듬지 않는다", () => {
  const near = [song("s1", 0, 10), { ...song("s2", 11, 10), from: 5, full: 30 }];
  expect(byId(trimSong(near, "s2", "start", 3), "s2").t).toBe(10);
  expect(byId(trimSong(near, "s2", "start", 50), "s2").d).toBeCloseTo(0.5);
  expect(byId(trimSong(near, "s2", "end", 0), "s2").d).toBeCloseTo(0.5);
});

test("노래의 뒤를 다듬으면 뒤가 따라오고, 파일보다 길게는 늘어나지 않는다", () => {
  const cut = trimSong(scene(), "s1", "end", 9);
  expect(times(cut)).toMatchObject({ s1: 0, a1: 1, b1: 6, l1: 9, l2: 11, s2: 13, a2: 14 });
  const back = trimSong(cut, "s1", "end", 99);
  expect(byId(back, "s1").d).toBeCloseTo(10);
  expect(times(back).s2).toBeCloseTo(14);
});

test("노래를 둘로 나누면 소리가 이어지는 두 조각이 되고, 다른 막대는 그대로다", () => {
  const cut = splitSong([{ ...song("s1", 0, 10), bpm: 75, firstBeat: 1.5 }, move("b1", "b", 6, 2)], "s1", 4, "new");
  const [left, right] = [byId(cut, "s1"), byId(cut, "new")];
  expect(left).toMatchObject({ t: 0, d: 4 });
  expect(right).toMatchObject({ t: 4, d: 6, file: "s1", bpm: 75, firstBeat: 1.5 });
  expect(fileSecond(right, 4)).toBeCloseTo(secondsAt(4));
  expect(isJoined(left, right)).toBe(true);
  expect(isJoined(left, { ...right, t: 5 })).toBe(false);
  expect(isJoined(left, song("s2", 4, 6))).toBe(false);
  expect(byId(cut, "b1").t).toBe(6);
  expect(byId(splitSong(cut, "new", 7, "third"), "third")).toMatchObject({ t: 7, d: 3, file: "s1" });
});

test("노래의 끝에 너무 가까우면 나누지 않는다", () => {
  expect(splitSong(scene(), "s1", 0.2, "new")).toBe(null);
  expect(splitSong(scene(), "s1", 9.8, "new")).toBe(null);
});

test("나눈 앞 조각을 빼면 뒤 조각과 그 안의 이동이 함께 당겨진다", () => {
  const cut = splitSong([song("s1", 0, 10), move("b1", "b", 6, 2)], "s1", 4, "new");
  expect(times(mixed.removeItem(cut, "s1"))).toEqual({ new: 0, b1: 2 });
});

test("없어진 파일을 다시 고르면 같은 파일의 조각들이 모두 새 파일을 쓴다. 새 파일이 짧으면 하지 않는다", () => {
  const cut = splitSong([song("s1", 0, 10)], "s1", 4, "right");
  const again = relinkSong(cut, "right", { name: "새 파일", d: 10 });
  // 파일의 이름표(file)는 그대로다. 그래야 다른 컴퓨터에 있는 같은 파일과 끊어지지 않는다
  expect(again.map((i) => [i.id, i.name, i.file, i.t, i.d])).toEqual([["s1", "새 파일", cut[0].file, 0, 4], ["right", "새 파일", cut[1].file, 4, 6]]);
});

test("조금 짧은 파일을 다시 연결하면 마지막 조각만 줄고, 조각이 안 남을 만큼 짧으면 받지 않는다", () => {
  const cut = [...splitSong([song("s1", 0, 130)], "s1", 65, "right"), line("l1", "a", 131, 2)];
  const again = relinkSong(cut, "s1", { name: "n", d: timeAtSecond(99.5) });
  expect(times(again)).toEqual({ s1: 0, right: 65, l1: 131 });
  expect(again[0].d).toBe(65);
  expect(again[1].d).toBeCloseTo(timeAtSecond(49.5));
  expect(relinkSong(cut, "s1", { name: "n", d: 65 })).toBe(null);
});

test("다듬고 나눈 노래를 저장했다 열어도 그대로다. 시작 자리가 숫자가 아니면 저장하지 않는다", () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const items = splitSong(trimSong([song("s1", 0, timeAtSecond(20))], "s1", "start", 3), "s1", 10, "new");
  expect(saveShow(storage, showWith(items), 1)).toBe(true);
  expect(loadShows(storage, 2).shows[0].acts[0].items).toEqual(items);
  expect(saveShow(storage, showWith([{ ...song("s1", 0, 10), from: "2" }]), 1)).toBe(false);
});

// ── 구간 이름표 ──
const named = () => setMark(setMark(song("s1", 0, 13), 6, "후렴"), 2, "1절"); // 13은 10초다
const seen = (one) => marksIn(one).map(({ name, t }) => [name, Number(t.toFixed(3))]);

test("이름표는 노래의 그 자리에 붙고 앞에서부터 나온다. 같은 자리에 다시 적으면 바뀌고, 비우면 없어진다", () => {
  expect(seen(named())).toEqual([["1절", 2.6], ["후렴", 7.8]]);
  expect(seen(setMark(named(), 6.01, "후렴 1"))).toEqual([["1절", 2.6], ["후렴 1", 7.8]]);
  expect(seen(setMark(named(), 6, "  "))).toEqual([["1절", 2.6]]);
  expect(marksIn(song("s1", 0, 13))).toEqual([]);
});

test("노래를 옮기고 다듬고 나눠도 이름표는 제 소리에 붙어 있다. 덜어 낸 곳의 이름표는 되살리면 돌아온다", () => {
  expect(seen({ ...named(), t: 1 })).toEqual([["1절", 3.6], ["후렴", 8.8]]);
  const cut = trimSong([named()], "s1", "start", 5.2);
  expect(seen(cut[0])).toEqual([["후렴", 7.8]]);
  expect(seen(trimSong(cut, "s1", "start", 0)[0])).toEqual([["1절", 2.6], ["후렴", 7.8]]);
  const [left, right] = splitSong([named()], "s1", 7.8, "new");
  expect(seen(left)).toEqual([["1절", 2.6]]); // 나눈 자리의 이름표는 뒤 조각의 것이다
  expect(seen(right)).toEqual([["후렴", 7.8]]);
});

test("없어진 파일을 다시 골라도 이름표와 박자는 남는다", () => {
  const [again] = relinkSong([{ ...named(), bpm: 75, firstBeat: 1.5 }], "s1", { name: "file2", d: 13 });
  expect(again).toMatchObject({ id: "s1", name: "file2", bpm: 75, firstBeat: 1.5 });
  expect(seen(again)).toEqual([["1절", 2.6], ["후렴", 7.8]]);
});

test("이름표가 있는 노래를 저장했다 열어도 그대로다. 자리가 숫자가 아니면 저장하지 않는다", () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  expect(saveShow(storage, showWith([named()]), 1)).toBe(true);
  expect(loadShows(storage, 2).shows[0].acts[0].items).toEqual([named()]);
  expect(saveShow(storage, showWith([{ ...named(), marks: [{ at: "2", name: "1절" }] }]), 1)).toBe(false);
});

test("노래가 끝난 뒤까지 걷는 사람이 있어도, 더 긴 파일로 바꾸면 뒤의 대사는 새 노래가 끝난 다음이다", () => {
  const items = [song("s1", 0, 10), move("a1", "a", 9, 3), line("l1", "b", 10, 2)];
  expect(times(relinkSong(items, "s1", { name: "n", d: 13 })).l1).toBe(13);
});

test("노래 앞의 대사를 지워도 노래와 함께 시작하는 이동이 0보다 앞으로 가지 않아서, 저장된다", () => {
  const [a, b] = [lineLength("가".repeat(14)), lineLength("가".repeat(8))]; // 더하고 빼면 소수가 아주 조금 모자란다
  const items = [line("l1", "a", 0, a), line("l2", "a", a, b), song("s1", a + b, 60), move("m", "a", a + b, 2)];
  const left = ["l1", "l2"].reduce(mixed.removeItem, items);
  expect(left.find((i) => i.id === "m").t).toBe(0);
  expect(isReadable(showWith(left))).toBe(true);
});

test("파일을 잘못 골랐다가 되돌리면, 길이가 달라서 없는 파일로 본다", () => {
  const one = song("s1", 0, timeAtSecond(100)); // 100초짜리 노래
  expect(isRightFile(one, 100)).toBe(true);
  expect(isRightFile(one, 98)).toBe(true); // 같은 노래도 파일마다 조금 다르다
  expect(isRightFile(one, 60)).toBe(false);
  expect(isRightFile({ ...one, d: 10, from: 20, full: 100 }, 100)).toBe(true); // 다듬은 노래는 원래 길이와 견준다
});

test("이름표에 이미 다른 파일이 들어 있으면, 새 이름표를 받아 조각 모두에 적는다", () => {
  const cut = splitSong([song("s1", 0, 10)], "s1", 4, "right");
  expect(relinkSong(cut, "right", { name: "n", d: 10, file: "f2" }).map((i) => i.file)).toEqual(["f2", "f2"]);
  expect(relinkSong([song("s1", 0, 10)], "s1", { name: "n", d: 10, file: "f2" })[0]).toMatchObject({ id: "s1", file: "f2" });
  expect(relinkSong([song("s1", 0, 10)], "s1", { name: "n", d: 10, file: "s1" })[0].file).toBe(undefined); // 그대로면 적지 않는다
});
