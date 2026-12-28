import { expect, test } from "vitest";
import { line, showWith } from "./fixtures.js";
import { applyChange, undoChange } from "../show/history.js";

test("되돌리면 고친 장과 지금으로 돌아간다", () => {
  const first = { show: showWith([]), actIndex: 0, now: 2, past: [] };
  const changed = applyChange(first, { show: showWith([line("l", "a", 2, 1)]), actIndex: 0, now: 3 });
  expect(undoChange({ ...changed, actIndex: 1, now: 9 })).toEqual(first);
});

test("내용이 같으면 쌓지 않고 지금만 바꾼다", () => {
  const first = { show: showWith([]), actIndex: 0, now: 0, past: [] };
  expect(applyChange(first, { show: showWith([]), actIndex: 0, now: 1 })).toEqual({ ...first, now: 1 });
  expect(undoChange(first)).toBe(first);
});
test("100번까지만 기억한다", () => {
  let state = { show: showWith([]), actIndex: 0, now: 0, past: [] };
  for (let n = 1; n <= 105; n++) state = applyChange(state, { show: { ...state.show, title: `${n}` }, actIndex: 0, now: 0 });
  expect(state.past).toHaveLength(100);
  expect(undoChange(state).show.title).toBe("104");
});

test("한 칸을 이어서 고치는 동안은 되돌리기 한 번으로 묶는다", () => {
  let state = { show: 0, actIndex: 0, now: 0, past: [] };
  const type = (show, key) => { state = applyChange(state, { ...state, show }, key); };
  type(1, "가로");
  type(12, "가로");
  expect(state.past.length).toBe(1);
  type(13, "깊이");
  type(14);
  type(15);
  expect(state.past.length).toBe(4);
  state = undoChange(undoChange(undoChange(state)));
  expect(state.show).toBe(12);
  type(16, "가로"); // 되돌린 뒤에는 새로 묶는다
  expect(undoChange(state).show).toBe(12);
});
