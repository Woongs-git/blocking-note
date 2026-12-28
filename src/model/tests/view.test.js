import { expect, test } from "vitest";
import { move, showWith } from "./fixtures.js";
import { addAct } from "../show/show.js";
import { nowIn, readView } from "../show/view.js";

const show = addAct(showWith([move("m", "a", 0, 2)]), "act2");

test("새로고침해도 보던 장과 지금으로 돌아온다", () => {
  expect(readView(show, '{"actIndex":0,"now":1.5}')).toEqual({ actIndex: 0, now: 1.5 });
  expect(readView(show, '{"actIndex":1,"now":0}')).toEqual({ actIndex: 1, now: 0 });
});

test("없는 장이나 지나친 때면 있는 곳으로 맞춘다", () => {
  expect(readView(show, '{"actIndex":7,"now":3}')).toEqual({ actIndex: 0, now: 0 });
  expect(readView(show, '{"actIndex":0,"now":9}')).toEqual({ actIndex: 0, now: 2 });
});

test("기억한 것이 없거나 망가졌으면 처음부터", () => {
  for (const text of [null, "{", "null", '{"actIndex":0,"now":"a"}']) {
    expect(readView(show, text)).toEqual({ actIndex: 0, now: 0 });
  }
});

test("막대가 지워져 장이 짧아졌으면 지금도 장의 끝으로 온다", () => {
  expect(nowIn(show, 0, 10)).toBe(2);
  expect(nowIn(show, 0, 1)).toBe(1);
});
