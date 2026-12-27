import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { line, move } from "../../model/tests/fixtures.js";
import { timeAtSecond, totalOf } from "../../model/flow.js";
import { splitSong } from "../../model/songs.js";
import { startPlaying } from "../startPlaying.js";

const song = (id, t, d) => ({ id, type: "song", name: `${id}.mp3`, t, d });

// 가짜 시계. 브라우저의 시계와 화면 갱신을 대신해서, 진짜로 기다리지 않고 시간을 넘긴다
let clock = 0;
let frames = new Map();
let count = 0;
beforeEach(() => {
  clock = 5000; // 앱을 연 지 한참 뒤에 재생해도 된다
  frames = new Map();
  vi.stubGlobal("performance", { now: () => clock });
  vi.stubGlobal("requestAnimationFrame", (fn) => { count += 1; frames.set(count, fn); return count; });
  vi.stubGlobal("cancelAnimationFrame", (id) => frames.delete(id));
});
afterEach(() => vi.unstubAllGlobals());

const settled = async () => { for (let i = 0; i < 5; i += 1) await null; }; // 기다리던 일(소리 틀기)이 끝나게 한다

// 1초에 화면을 열 번 그린다
async function pass(seconds) {
  await settled();
  for (let i = 0; i < Math.round(seconds * 10); i += 1) {
    clock += 100;
    const due = [...frames.values()];
    frames.clear();
    due.forEach((fn) => fn(clock));
    await settled();
  }
}

// 가짜 음악. 소리는 나지 않고, 무엇을 틀라고 했는지만 적는다. sound가 null이면 소리가 안 나는 중이다
function playing(items, { from = 0, speed = 1, play = async () => {} } = {}) {
  const seen = { now: from, ended: 0, said: [], sound: null };
  const music = { play: vi.fn(play), stop: vi.fn(), heard: () => seen.sound };
  const player = startPlaying({
    from, speed, music, total: totalOf(items), items: () => items,
    setNow: (t) => { seen.now = t; }, onEnd: () => { seen.ended += 1; }, say: (text) => seen.said.push(text),
  });
  return { seen, music, player };
}

test("시간이 흐른 만큼 '지금'이 가고, 끝에 닿으면 멈춘다", async () => {
  const { seen } = playing([move("m", "a", 0, timeAtSecond(3))]);
  await pass(2);
  expect(seen.now).toBeCloseTo(timeAtSecond(2));
  await pass(2);
  expect(seen).toMatchObject({ now: timeAtSecond(3), ended: 1, said: ["재생 끝"] });
  expect(frames.size).toBe(0); // 끝난 뒤에는 화면을 더 그리지 않는다
});

test("가운데서 시작하고, 빠르기만큼 빨리 간다", async () => {
  const items = [move("m", "a", 0, 50)];
  for (const speed of [0.5, 2, 4]) {
    const { seen, player } = playing(items, { from: 10, speed });
    await pass(1);
    expect(seen.now).toBeCloseTo(10 + timeAtSecond(speed));
    player.stop();
  }
});

test("뒤로 가면 처음에서 멈추고, 음악은 틀지 않는다", async () => {
  const { seen, music } = playing([song("s1", 0, 20)], { from: timeAtSecond(3), speed: -2 });
  await pass(1);
  expect(seen.now).toBeCloseTo(timeAtSecond(1));
  await pass(1);
  expect(seen).toMatchObject({ now: 0, ended: 1, said: ["처음에 도달"] });
  expect(music.play).not.toHaveBeenCalled();
});

test("멈추면 '지금'이 그 자리에 있고 소리도 멈춘다", async () => {
  const { seen, music, player } = playing([song("s1", 0, 20)]);
  await pass(1);
  const at = seen.now;
  music.stop.mockClear();
  player.stop();
  await pass(2);
  expect(seen).toMatchObject({ now: at, ended: 0 });
  expect(music.stop).toHaveBeenCalled();
});

test("소리가 나기 시작한 다음에 움직인다. 기다리다 멈추면 뒤늦게 움직이지 않는다", async () => {
  for (const stopFirst of [false, true]) {
    let ready;
    const { seen, player } = playing([song("s1", 0, 20)], { play: () => new Promise((done) => { ready = done; }) });
    await pass(3);
    expect(seen.now).toBe(0);
    if (stopFirst) player.stop();
    ready();
    await pass(1);
    expect(seen.now).toBeCloseTo(stopFirst ? 0 : timeAtSecond(1));
    player.stop();
  }
});

test("화면이 소리와 어긋나면 소리에 맞춘다", async () => {
  const { seen } = playing([song("s1", 0, 20)]);
  await pass(1);
  seen.sound = 5;
  await pass(0.1);
  expect(seen.now).toBe(5);
  seen.sound = null; // 소리를 모르는 동안에는 맞춘 자리에서 이어 간다
  await pass(1);
  expect(seen.now).toBeCloseTo(5 + timeAtSecond(1));
});

test("대사가 끝나고 노래에 닿으면 노래의 처음부터 틀고, 노래가 끝나면 소리를 멈추고 이어 간다", async () => {
  const items = [line("l1", "a", 0, 2), song("s1", 2, 3), line("l2", "a", 5, 10)];
  const { seen, music } = playing(items);
  await pass(1);
  expect(music.play).not.toHaveBeenCalled();
  await pass(1);
  expect(music.play.mock.calls).toEqual([[2, 1]]); // 화면이 조금 늦게 알아채도 노래의 첫머리를 자르지 않는다
  music.stop.mockClear();
  await pass(3);
  expect(music.stop).toHaveBeenCalledTimes(1);
  expect(music.play).toHaveBeenCalledTimes(1);
  expect(seen.now).toBeGreaterThan(5);
});

test("나눈 노래의 두 조각이 붙어 있으면 다시 틀지 않는다. 다른 노래면 새로 튼다", async () => {
  const joined = splitSong([song("s1", 0, 20)], "s1", 2, "s2");
  const one = playing(joined);
  await pass(3);
  expect(one.music.play).toHaveBeenCalledTimes(1);
  one.player.stop();
  const two = playing([song("s1", 0, 2), song("s2", 2, 18)]);
  await pass(3);
  expect(two.music.play.mock.calls).toEqual([[0, 1], [2, 1]]);
});

test("음악을 틀지 못하면 알리고 움직임은 계속한다", async () => {
  const { seen } = playing([song("s1", 0, 20)], { play: async () => { throw new Error("막힘"); } });
  await pass(1);
  expect(seen.said).toEqual(["음악 재생 실패. 움직임만 재생"]);
  expect(seen.now).toBeCloseTo(timeAtSecond(1));
});

test("재생하던 중에 다른 때로 넘기면 거기서부터 이어 간다", async () => {
  const { seen, music, player } = playing([move("m", "a", 0, 10), song("s1", 10, 30)]);
  await pass(1);
  player.jump(20);
  await pass(1);
  expect(music.play.mock.calls).toEqual([[20, 1]]);
  expect(seen.now).toBeCloseTo(20 + timeAtSecond(1));
  expect(frames.size).toBe(1); // 두 군데서 한꺼번에 움직이지 않는다
});

test("재생하는 사이에 고친 막대로 다음 노래를 찾는다", async () => {
  let items = [move("m", "a", 0, 20)];
  const music = { play: vi.fn(async () => {}), stop() {}, heard: () => null };
  startPlaying({ from: 0, speed: 1, music, total: 20, items: () => items, setNow() {}, onEnd() {}, say() {} });
  await pass(1);
  items = [...items, song("s1", 2, 5)];
  await pass(1);
  expect(music.play.mock.calls).toEqual([[2, 1]]);
});
