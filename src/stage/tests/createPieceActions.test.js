import { expect, test } from "vitest";
import { createPieceActions } from "../createPieceActions.js";
import { line, path, showWith } from "../../model/tests/fixtures.js";

const table = { id: "t1", name: "책상", shape: "box", x: 0, y: 4, w: 2, d: 1, angle: 0 };
const pushed = { id: "m1", type: "move", pieceId: "t1", t: 0, d: 2, memo: "천천히", path: path([0, 4], [2, 4]) };

// 화면 흉내. 막대와, 마지막에 고른 것을 돌려준다
function screen(items, { now = 0, pickedItem = null, snap = false } = {}) {
  const act = { ...showWith(items).acts[0], setPieces: [table] };
  const seen = { items, now, picked: null };
  const nothing = () => {};
  const actions = createPieceActions({ show: showWith(items), act, now, pickedItem, pickedPiece: table, select: nothing, setPicked: (picked) => { seen.picked = picked; }, change: nothing, say: nothing }, {
    changeItems: (fn) => Object.assign(seen, fn(seen.items)),
    changeShow: nothing, settle: nothing, closeForm: nothing, snap, movingPiece: null, setMovingPiece: nothing, setDrawing: nothing, setFreshPiece: nothing,
  });
  return { seen, push: (...points) => actions.pushPiece(table, path(...points)) };
}
const moves = (seen) => seen.items.filter((i) => i.type === "move");

test("대도구를 밀면 '지금'부터 가는 이동이 생긴다. 거의 안 움직였으면 생기지 않는다", () => {
  const { seen, push } = screen([]);
  push([0, 0], [0.01, 0]);
  expect(seen.items).toEqual([]);
  push([0, 0], [2.2, 0]);
  expect(moves(seen)).toMatchObject([{ pieceId: "t1", t: 0 }]);
  expect(moves(seen)[0].path.at(-1).x).toBeCloseTo(2.2);
  expect(seen.picked).toEqual({ kind: "piece", id: "t1" });
});

test("0.5m 맞춤이면 도착 자리도 맞춘다", () => {
  const { seen, push } = screen([], { snap: true });
  push([0, 0], [2.2, 0]);
  expect(moves(seen)[0].path.at(-1).x).toBeCloseTo(2);
});

test("대사가 시작하는 때면 그 대사에 붙고, 대사는 밀리지 않는다", () => {
  const { seen, push } = screen([line("l1", "a", 0, 3), line("l2", "b", 3, 3)], { now: 3 });
  push([0, 0], [2, 0]);
  expect(moves(seen)).toMatchObject([{ pieceId: "t1", t: 3 }]);
  expect(seen.items.filter((i) => i.type === "line").map((i) => i.t)).toEqual([0, 3]);
  expect(seen.picked).toEqual({ kind: "item", id: moves(seen)[0].id });
});

test("이동 막대를 고르고 밀면 새로 만들지 않고 그 길을 다시 그린다", () => {
  const { seen, push } = screen([pushed], { pickedItem: pushed });
  push([0, 0], [-3, 0]);
  expect(moves(seen)).toMatchObject([{ id: "m1", memo: "천천히" }]);
  expect(moves(seen)[0].path.at(-1).x).toBeCloseTo(-3);
});
