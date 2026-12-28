import { expect, test } from "vitest";
import { createDraw } from "../createDraw.js";
import { line, move, path, showWith } from "../../model/tests/fixtures.js";

// 화면 흉내. 막대와, 마지막에 고른 것을 돌려준다
function screen(items, pickedId, now = 0) {
  const show = showWith(items);
  const seen = { items, picked: "그대로" };
  const nothing = () => {};
  const draw = createDraw(
    { show, act: show.acts[0], now, group: null, pickedItem: items.find((i) => i.id === pickedId) ?? null, select: nothing, setPicked: (picked) => { seen.picked = picked; }, say: nothing },
    { changeItems: (fn) => Object.assign(seen, fn(seen.items)), stepping: false, closeForm: nothing, namesOf: (ids) => ids.join(), piecesText: (ids) => ids.join() },
  );
  return { seen, draw: (id) => draw([id], path([0, 0], [2, -1])) };
}
const moveOf = (seen, id) => seen.items.find((i) => i.type === "move" && i.personId === id);

test("대사의 이동을 고른 채 다른 사람을 그리면, 같은 대사에서 출발하고 새 길이 골라진다", () => {
  const { seen, draw } = screen([line("L", "a", 0, 2), move("A", "a", 0, 2, [-7, 6], [-3, 4])], "A");
  draw("b");
  expect(moveOf(seen, "b").t).toBe(0);
  expect(moveOf(seen, "a").t).toBe(0);
  expect(seen.picked).toEqual({ kind: "item", id: moveOf(seen, "b").id }); // Delete와 빠르기가 앞 사람의 이동에 먹히지 않는다
});

test("대사를 고른 채 그리면 대사가 그대로 골라져 있다", () => {
  const { seen, draw } = screen([line("L", "a", 0, 2)], "L");
  draw("b");
  expect(moveOf(seen, "b").t).toBe(0);
  expect(seen.picked).toBe("그대로");
});
