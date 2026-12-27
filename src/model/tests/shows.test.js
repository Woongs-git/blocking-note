import { expect, test } from "vitest";
import { mergeShows } from "../shows.js";

const show = (id, updatedAt, title = id) => ({ id, updatedAt, title });

test("다른 탭이 고친 공연만 새로 연다", () => {
  const mine = [show("a", 1), show("b", 1)];
  const latest = [show("a", 1), show("b", 5), show("c", 5)];
  expect(mergeShows(mine, latest, [])).toEqual({ shows: latest, changed: ["b", "c"] });
});

test("저장하지 못한 공연은 옛 내용으로 덮지 않는다", () => {
  const mine = [show("a", 3, "고침"), show("new", 3)];
  const latest = [show("a", 1), show("b", 1)];
  expect(mergeShows(mine, latest, ["a", "new"])).toEqual({ shows: [mine[0], show("b", 1), mine[1]], changed: ["b"] });
});

test("지웠는데 저장하지 못한 공연은 다시 나타나지 않는다", () => {
  expect(mergeShows([], [show("a", 1)], ["a"])).toEqual({ shows: [], changed: [] });
});
