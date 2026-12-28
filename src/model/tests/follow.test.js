import { expect, test } from "vitest";
import { leftFor, isInView, speechAt, topFor } from "../flow/follow.js";
import { groupMove, line, move } from "./fixtures.js";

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

test("지금 말하고 있는 대사를 찾는다. 지문과 이동은 아니다", () => {
  const items = [line("l1", "a", 0, 2), move("m1", "b", 1, 3), { ...line("n1", null, 0, 9), kind: "direction" }, line("l2", "b", 2, 2), line("l3", "c", 5, 1)];
  expect([0, 1.9, 2, 4.5, 5.5].map((now) => speechAt(items, now)?.id)).toEqual(["l1", "l1", "l2", undefined, "l3"]);
});

test("대사가 겹치면 나중에 시작한 것을 따라가고, 그룹의 대사도 찾는다", () => {
  const { path, ...group } = groupMove("g1", "g", ["a", "b"], 1, 2, [0, 0], [1, 0]);
  expect(speechAt([line("l1", "c", 0, 4), { ...group, type: "line", text: "와!" }], 1.5).id).toBe("g1");
});

test("줄이 가려져 있으면 보일 만큼만 위아래로 옮긴다", () => {
  const rows = { top: 100, height: 200, ruler: 26 }; // 126부터 300까지가 보인다
  expect(topFor(rows, { top: 150, height: 52 })).toBe(100); // 보이면 그대로
  expect(topFor(rows, { top: 280, height: 52 })).toBe(132); // 아래로 가려짐
  expect(topFor(rows, { top: 110, height: 52 })).toBe(84); // 시간 띠에 가려짐
  expect(topFor({ ...rows, height: 60 }, { top: 280, height: 52 })).toBe(100); // 칸이 한 줄보다 낮으면 옮기지 않는다
});
