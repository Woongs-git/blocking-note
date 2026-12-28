import { expect, test } from "vitest";
import { loudness, wavePath } from "../music/wave.js";

test("짧은 구간마다 소리의 크기를 재고, 가장 큰 곳을 1로 맞춘다", () => {
  // 1초에 4칸인 소리를 1초에 2번 잰다: 조용함, 보통, 큼
  const quiet = [0, 0], middle = [0.2, -0.2], loud = [0.4, -0.4];
  const result = loudness([[...quiet, ...middle, ...loud]], 4, 2);
  expect(result.map((v) => +v.toFixed(3))).toEqual([0, 0.5, 1]);
});

test("한쪽에서만 나는 소리도 보인다", () => {
  expect(loudness([[0, 0], [0.3, 0.3]], 2, 1)).toEqual([1]);
});

test("소리가 전혀 없어도 망가지지 않는다", () => {
  expect(loudness([[0, 0, 0, 0]], 2, 1)).toEqual([0, 0]);
});

test("파형은 가운데 줄을 기준으로 위아래가 같고, 조용한 곳은 조금 키워 그린다", () => {
  expect(wavePath([0, 1, 0.25])).toBe("M0 1L1 0L2 0.5L2 1.5L1 2L0 1Z");
});
