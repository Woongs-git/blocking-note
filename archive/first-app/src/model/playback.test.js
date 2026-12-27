import { expect, test } from "vitest";
import { path, sample } from "./fixtures.js";
import { playbackAt, rowLengths } from "./playback.js";
import { addMoves, addPerson } from "./show.js";

// 첫 줄은 길이 6이라 1초, 둘째 줄은 길이 30이라 최대인 4초 걸린다. 줄마다 끝에서 0.8초 멈춘다.
test.each([
  [0, { index: 0, progress: 0, done: false }],
  [500, { index: 0, progress: 0.5, done: false }],
  [1400, { index: 0, progress: 1, done: false }], // 멈춰 있는 중
  [1800, { index: 1, progress: 0, done: false }],
  [3800, { index: 1, progress: 0.5, done: false }],
  [6600, { index: 1, progress: 1, done: true }],
  [99999, { index: 1, progress: 1, done: true }],
])("%i밀리초가 지나면 몇 번 줄의 어디쯤인지 안다", (ms, expected) => {
  expect(playbackAt(ms, [6, 30])).toEqual(expected);
});

test("아무도 안 움직이는 줄도 1초는 보여 준다", () => {
  expect(playbackAt(500, [0])).toEqual({ index: 0, progress: 0.5, done: false });
});

test("줄의 길이는 가장 긴 길에 맞추고, 무대 뒤로 가는 길은 세지 않는다", () => {
  const two = addPerson(sample, "민수", "a1");
  const both = addMoves(two, "c1", { a1: path([11, 8], [7, 8]) }, "n1").show;
  expect(rowLengths(both)).toEqual([11, expect.any(Number), 0]); // 나 11칸, 민수 4칸
  const backstage = addMoves(two, "c3", { a1: path([11, 8], [-11, 8]) }, "n1").show;
  expect(rowLengths(backstage)[2]).toBe(0);
});
