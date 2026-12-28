import { expect, test } from "vitest";
import { positionAt } from "../stage/act.js";
import { move, path, showWith, stage, times } from "./fixtures.js";
import { insertItems, movesAtLine, reuseOld } from "../flow/flow.js";
import { addAct, placePiece, removePeople, removeSetPiece, reshapePiece, resizeStage } from "../show/show.js";
import { saveShow, loadShows } from "../show/storage.js";

const push = (id, pieceId, t, d, ...pts) => ({ id, type: "move", pieceId, t, d, memo: "", path: path(...pts) });
const desk = { id: "desk", name: "책상", shape: "box", x: 0, y: 4, w: 2, d: 1, angle: 0 };
const tree = { ...desk, id: "tree", name: "나무", x: 4 };
function scene(items) {
  const show = showWith(items);
  show.acts[0].setPieces = [desk, tree];
  return show;
}
const spotOf = (show, id, t, i = 0) => positionAt(show.acts[i], id, t, show.stage);

test("대도구는 길을 따라 움직이고, 움직이지 않는 것은 그대로 있다", () => {
  const show = scene([push("m", "desk", 1, 2, [0, 4], [4, 4])]);
  expect([0, 2, 9].map((t) => spotOf(show, "desk", t).x)).toEqual([0, 2, 4]);
  expect(spotOf(show, "tree", 9)).toMatchObject({ x: 4, y: 4 });
});

test("윙에서 반대쪽 윙으로 곧게 가도 무대를 지나간다. 무대 뒤로 돌지 않는다", () => {
  const show = scene([push("m", "desk", 0, 2, [-7, 4], [7, 4])]);
  show.acts[0].setPieces = [{ ...desk, x: -7 }];
  expect(spotOf(show, "desk", 1)).toEqual({ x: 0, y: 4 });
});

test("같은 대도구의 이동끼리만 겹칠 수 없다", () => {
  const first = push("m", "desk", 0, 2, [0, 4], [4, 4]);
  const added = (item) => times(insertItems([first], [item], 0).items);
  expect(added(push("n", "desk", 0, 1, [0, 4], [1, 4]))).toEqual({ n: 0, m: 1 });
  expect(added(push("n", "tree", 0, 1, [4, 4], [5, 4]))).toEqual({ n: 0, m: 0 });
  expect(added(move("n", "a", 0, 1))).toEqual({ n: 0, m: 0 }); // 배우가 함께 걸을 수 있다
  expect(movesAtLine([first], ["desk"], 0).old).toEqual([first]);
});

test("새 장은 대도구가 옮겨진 자리에서 시작한다", () => {
  const show = addAct(scene([push("m", "desk", 0, 2, [0, 4], [4, 2])]), "act2");
  expect(show.acts[1].setPieces.map(({ x, y }) => [x, y])).toEqual([[4, 2], [4, 4]]);
});

test("움직이기 전에 옮기면 처음 자리가, 움직인 뒤에 옮기면 도착 자리가 바뀐다", () => {
  const show = scene([push("m", "desk", 1, 2, [0, 4], [4, 4])]);
  const before = placePiece(show, 0, "desk", { x: -2, y: 4 }, 0);
  expect([before.now, spotOf(before.show, "desk", 0).x, spotOf(before.show, "desk", 9).x]).toEqual([0, -2, 4]);
  const after = placePiece(show, 0, "desk", { x: 5, y: 6 }, 2); // 가는 도중에 옮겨도 도착 자리를 바꾼다
  expect(after.now).toBe(3);
  expect(spotOf(after.show, "desk", 0)).toMatchObject({ x: 0, y: 4 });
  expect(spotOf(after.show, "desk", 3)).toEqual({ x: 5, y: 6 });
});

test("크기를 바꾸면서 가운데가 옮겨지면 길도 함께 옮겨진다", () => {
  const show = reshapePiece(scene([push("m", "desk", 0, 2, [0, 4], [4, 4])]), 0, "desk", { w: 3 }, { x: 0.5, y: 0 });
  expect(show.acts[0].setPieces[0].w).toBe(3);
  expect([0, 9].map((t) => spotOf(show, "desk", t).x)).toEqual([0.5, 4.5]);
});

test("대도구를 지우면 그 이동도 지워지고, 배역을 지우면 남는다", () => {
  const show = scene([push("m", "desk", 0, 2, [0, 4], [4, 4]), push("n", "tree", 0, 1, [4, 4], [5, 4]), move("a1", "a", 0, 1)]);
  expect(removeSetPiece(show, 0, "desk").acts[0].items.map((i) => i.id).sort()).toEqual(["a1", "n"]);
  expect(removePeople(show, ["a"]).acts[0].items.map((i) => i.id).sort()).toEqual(["m", "n"]);
});

test("무대 크기를 바꾸면 대도구의 길도 맞춰지고, 저장했다 열어도 남는다", () => {
  const show = scene([push("m", "desk", 0, 2, [0, 4], [3, 4])]);
  expect(spotOf(resizeStage(show, { ...stage, width: 24 }), "desk", 9).x).toBe(6);
  const box = {};
  const storage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  expect(saveShow(storage, show, 1)).toBe(true);
  expect(loadShows(storage, 2).shows[0].acts[0].items).toEqual(show.acts[0].items);
  expect(saveShow(storage, scene([push("m", "없는 것", 0, 2, [0, 4], [3, 4])]), 1)).toBe(false);
});

test("배역과 대도구를 함께 넣으면 같은 때에 출발한다. 하나가 움직이는 중이면 모두 기다린다", () => {
  const busy = push("m", "desk", 0, 2, [0, 4], [4, 4]);
  const { items } = insertItems([busy], [move("a1", "a", 0, 1), push("n", "desk", 0, 1, [4, 4], [5, 4])], 1);
  expect(times(items)).toEqual({ m: 0, a1: 2, n: 2 });
});

test("함께 다시 그리면 각자의 옛 막대 이름표와 메모를 이어 쓴다", () => {
  const old = [{ ...move("a1", "a", 0, 1), memo: "천천히" }, push("m", "desk", 0, 1, [0, 4], [1, 4])];
  const added = [push("새2", "desk", 0, 2, [0, 4], [3, 4]), move("새1", "a", 0, 2)];
  expect(reuseOld(added, old).map((i) => [i.id, i.memo, i.d])).toEqual([["m", "", 2], ["a1", "천천히", 2]]);
  expect(reuseOld(added, old.slice(0, 1)).map((i) => i.id)).toEqual(["새2", "a1"]); // 처음 움직이는 것은 새 이름표
});
