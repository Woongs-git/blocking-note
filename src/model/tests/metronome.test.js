import { expect, test } from "vitest";
import { beatsIn, readBpm, readFirstBeat } from "../music/metronome.js";

test("메트로놈은 노래의 처음부터 같은 간격으로 울린다", () => {
  expect(beatsIn({ bpm: 120 }, 0, 1.2).map((b) => b.at)).toEqual([0, 0.5, 1]);
  expect(beatsIn({ bpm: 120 }, 10.1, 11.2).map((b) => b.at)).toEqual([10.5, 11]); // 중간부터 재생해도 박자 자리는 같다
});

test("4분의 4박이라 네 박마다 첫 박이 세다. 중간부터 재생해도 센 박의 자리는 같다", () => {
  expect(beatsIn({ bpm: 60 }, 0, 9).map((b) => b.strong)).toEqual([true, false, false, false, true, false, false, false, true]);
  expect(beatsIn({ bpm: 60 }, 6, 9)).toEqual([{ at: 6, strong: false }, { at: 7, strong: false }, { at: 8, strong: true }]);
});

test("첫 박 자리를 정하면 거기서부터 울리고, 네 박도 거기서부터 묶는다", () => {
  const song = { bpm: 60, firstBeat: 1.9 };
  expect(beatsIn(song, 0, 1.9)).toEqual([]); // 노래 앞의 조용한 곳
  const beats = beatsIn(song, 0, 6.5);
  expect(beats.map((b) => +b.at.toFixed(2))).toEqual([1.9, 2.9, 3.9, 4.9, 5.9]);
  expect(beats.map((b) => b.strong)).toEqual([true, false, false, false, true]);
});

test("조금씩 이어서 물어도 같은 박을 두 번 울리거나 빠뜨리지 않는다", () => {
  const song = { bpm: 97, firstBeat: 0.37 };
  const times = Array.from({ length: 101 }, (_, i) => i * 0.1);
  const beats = times.slice(1).flatMap((to, i) => beatsIn(song, times[i], to));
  expect(beats).toEqual(beatsIn(song, 0, times.at(-1)));
});

test("빠르기는 30부터 300까지의 정수다. 숫자가 아니면 쓰던 값을 지킨다", () => {
  expect(readBpm("96")).toBe(96);
  expect(readBpm("96.4")).toBe(96);
  expect(readBpm("5")).toBe(30);
  expect(readBpm("999")).toBe(300);
  expect(readBpm("빠르게", 96)).toBe(96);
  expect(readBpm("", 96)).toBe(96);
  expect(readBpm(undefined)).toBe(100); // 빠르기를 정하지 않은 노래
});

test("첫 박의 초는 노래 안에서 0.01초까지 읽고, 숫자가 아니면 쓰던 값을 지킨다", () => {
  expect(readFirstBeat("1.9", 0, 210)).toBe(1.9);
  expect(readFirstBeat("1.234", 0, 210)).toBe(1.23);
  expect(readFirstBeat("0", 1.9, 210)).toBe(0);
  expect(readFirstBeat("-3", 1.9, 210)).toBe(0);
  expect(readFirstBeat("999", 1.9, 210)).toBe(210); // 노래보다 길게 적음
  expect(readFirstBeat("하나", 1.9, 210)).toBe(1.9);
  expect(readFirstBeat(" ", 1.9, 210)).toBe(1.9);
});
