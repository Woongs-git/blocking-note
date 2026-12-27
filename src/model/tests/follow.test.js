import { expect, test } from "vitest";
import { leftFor, isInView } from "../follow.js";

// 막대 칸: 왼쪽 100은 이름 칸, 폭 1000, 지금 500만큼 넘겨져 있다 → 600부터 1440까지가 편하게 보인다
const view = { left: 500, width: 1000, label: 100 };

test("지금이 이름 칸에 가리거나 오른쪽 끝에 닿으면 안 보이는 것이다", () => {
  expect([590, 610, 1430, 1450].map((x) => isInView(view, x))).toEqual([false, true, true, false]);
});

test("지금이 보이면 화면은 그대로다", () => {
  expect(leftFor(view, 1000)).toBe(500);
});

test("지금이 밖으로 나가면 가운데에 오게 옮긴다", () => {
  expect(leftFor(view, 1450)).toBe(950);
  expect(leftFor(view, 550)).toBe(50);
});
