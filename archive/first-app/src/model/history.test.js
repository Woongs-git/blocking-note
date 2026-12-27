import { expect, test } from "vitest";
import { path, sample } from "./fixtures.js";
import { applyChange, undoChange } from "./history.js";
import { addMoves, createShow, setStarts } from "./show.js";

const drawn = () => applyChange({ show: sample, cueId: "c1", past: [] }, addMoves(sample, "c1", { me: path([0, 4], [0, 8]) }, "n1"));

test("새 줄과 길이 한 번에 되돌아가고, 보고 있던 줄도 돌아온다", () => {
  const state = drawn();
  expect(state.cueId).toBe("n1");
  expect(undoChange(state)).toEqual({ show: sample, cueId: "c1", past: [] });
});

test("내용이 그대로면 기록하지 않는다", () => {
  const state = drawn();
  const same = applyChange(state, { show: structuredClone(state.show), cueId: "c2" });
  expect(same.past).toHaveLength(1);
  expect(same.cueId).toBe("c2");
});

test("최근 100번까지만 기억한다", () => {
  let state = { show: createShow(), cueId: null, past: [] };
  for (let i = 1; i <= 101; i++) {
    state = applyChange(state, { show: setStarts(state.show, { me: { x: i / 100, y: 0 } }), cueId: null });
  }
  expect(state.past).toHaveLength(100);
  expect(state.past[0].show.people[0].start.x).toBe(0.01); // 가장 오래된 것부터 버린다
});

test("되돌릴 것이 없으면 그대로다", () => {
  const state = { show: sample, cueId: "c1", past: [] };
  expect(undoChange(state)).toBe(state);
});
