import { expect, test } from "vitest";
import { move, line, groupMove, times, showWith, stage, path, dance } from "./fixtures.js";
import { addGroup, addPeople, setStarts, resizeStage, addAct, joinActs, startFromBefore, isJoined, moveAct, removeAct, groupOf, ungroup, parseNames, addEnsemble, setMembers, renamePerson, removePerson, removePeople, ownItems, addSetPiece, updateSetPiece, removeSetPiece, createShow, stageProblem } from "../show/show.js";
import { positionAt } from "../stage/act.js";
import { newPersonSpot } from "../stage/stage.js";
import { loadShows, saveShow } from "../show/storage.js";

test("새 공연은 빈 1장을 갖고, 이름이 빈 제작진은 뺀다", () => {
  const staff = [{ role: "연출", name: " 김 " }, { role: "안무", name: " " }];
  const show = createShow({ id: "s", actId: "x", title: " 햄릿 ", stage, staff });
  expect(show.title).toBe("햄릿");
  expect(show.staff).toEqual([{ role: "연출", name: "김" }]);
  expect(show.acts).toEqual([{ id: "x", starts: {}, setPieces: [], items: [] }]);
});

test("무대 크기는 폭 3~40, 깊이 3~30, 윙 1~10. 윙을 적기 전의 기록도 맞다", () => {
  expect(stageProblem({ width: 12, depth: 8 })).toBe(null);
  expect(stageProblem({ width: 3, depth: 30 })).toBe(null);
  expect(stageProblem({ width: 41, depth: 8 })).toBe("width");
  expect(stageProblem({ width: 12, depth: 2 })).toBe("depth");
  expect(stageProblem({ width: NaN, depth: 8 })).toBe("width");
  expect(stageProblem({ width: 12, depth: 8, wing: 10 })).toBe(null); // 윙 폭을 하나만 적던 기록
  expect(stageProblem({ width: 12, depth: 8, wingLeft: 0, wingRight: 2 })).toBe("wingLeft");
  expect(stageProblem({ width: 12, depth: 8, wingLeft: 2, wingRight: 11 })).toBe("wingRight");
  expect(stageProblem({ width: 12, depth: 8, wingLeft: null, wingRight: 2 })).toBe("wingLeft");
});

test("무대 크기를 바꾸면 시작 자리, 길, 그룹 길, 대도구가 함께 옮겨진다", () => {
  const items = [move("m", "a", 0, 1, [-7, 6], [3, 4]), groupMove("gm", "g", ["a", "b"], 1, 1, [0, 0], [3, -2])];
  const show = showWith(items, { groups: [{ id: "g", name: "앙상블", color: "#475063", memberIds: ["a", "b"] }] });
  show.acts[0].setPieces = [{ id: "p", name: "나무", x: -3, y: 4 }, { id: "q", name: "문", x: 7, y: 9 }];
  const { stage: size, acts: [act] } = resizeStage(show, { width: 20, depth: 10 });
  expect(size).toEqual({ width: 20, depth: 10 });
  expect(act.starts.a).toEqual({ x: -11, y: 7.5 });
  expect(act.items[0].path).toEqual(path([-11, 7.5], [5, 5]));
  expect(act.items[1].path).toEqual(path([0, 0], [5, -2.5]));
  expect(act.setPieces[0]).toEqual({ id: "p", name: "나무", x: -5, y: 5 });
  expect(act.setPieces[1]).toMatchObject({ x: 11, y: 11 }); // 윙과 백스테이지에 둔 것은 무대 끝에서의 거리를 지킨다
});
test("시작 자리는 고른 장만 바뀐다", () => {
  const show = setStarts(addAct(showWith([]), "act2"), 1, { a: { x: 1, y: 1 } });
  expect(show.acts.map((act) => act.starts.a)).toEqual([{ x: -7, y: 6 }, { x: 1, y: 1 }]);
});

test("배역은 모든 장에 시작 자리를 갖는다", () => {
  const base = showWith([]);
  const two = { ...base, acts: [base.acts[0], { ...base.acts[0], id: "act2" }] };
  const show = addPeople(two, [{ id: "c", name: "가은" }]);
  expect(show.acts.map((act) => act.starts.c)).toEqual([newPersonSpot(2, stage), newPersonSpot(2, stage)]);
});

test("새 장은 마지막 장이 끝난 자리와 그 대도구로 시작한다", () => {
  const base = showWith([move("m", "a", 0, 1, [-7, 6], [1, 2])]);
  base.acts[0].setPieces = [{ id: "p", name: "나무", x: 0, y: 5 }];
  const show = addAct(base, "act2");
  expect(show.acts[1]).toEqual({
    id: "act2", starts: { a: { x: 1, y: 2 }, b: { x: 7, y: 6 } }, setPieces: base.acts[0].setPieces, items: [],
  });
});

// 1장에서 a가 [1, 2]로 걷고, 2장은 거기서 [3, 3]으로 걷고, 3장이 그 뒤를 잇는다
function threeActs() {
  const base = showWith([move("m", "a", 0, 1, [-7, 6], [1, 2])]);
  base.acts[0].setPieces = [{ id: "p", name: "나무", x: 0, y: 5 }];
  const two = addAct(base, "act2");
  two.acts[1].items = [move("m2", "a", 0, 1, [1, 2], [3, 3])];
  return addAct(two, "act3");
}
const walkTo = (show, x, y) => ({ ...show, acts: show.acts.map((act, i) => (i === 0 ? { ...act, items: [move("m", "a", 0, 1, [-7, 6], [x, y])] } : act)) });
const startsOf = (show, id) => show.acts.map((act) => act.starts[id]);

test("앞 장의 끝 자리를 고치면 다음 장의 시작 자리도 따라온다. 다음 장에서 걷지 않는 사람은 그다음 장까지 이어진다", () => {
  const show = threeActs();
  expect(startsOf(joinActs(show, walkTo(show, -3, 1)), "a")).toEqual([{ x: -7, y: 6 }, { x: -3, y: 1 }, { x: 3, y: 3 }]);
  const moved = setStarts(show, 0, { b: { x: 5, y: 5 } });
  expect(startsOf(joinActs(show, moved), "b")).toEqual(Array(3).fill({ x: 5, y: 5 }));
});

test("대도구도 따라온다", () => {
  const show = threeActs();
  const moved = joinActs(show, updateSetPiece(show, 0, "p", { x: 2, y: 2 }));
  expect(moved.acts.map((act) => [act.setPieces[0].x, act.setPieces[0].y])).toEqual(Array(3).fill([2, 2]));
});

test("다음 장에서 직접 옮긴 시작 자리는 그대로 둔다", () => {
  const show = setStarts(threeActs(), 1, { a: { x: 6, y: 6 } });
  expect(startsOf(joinActs(show, walkTo(show, -3, 1)), "a")[1]).toEqual({ x: 6, y: 6 });
});

test("장을 지우거나 순서를 바꾼 것만으로는 시작 자리가 바뀌지 않는다", () => {
  const show = threeActs();
  for (const next of [removeAct(show, 1), moveAct(show, 0, 2)]) expect(joinActs(show, next)).toEqual(next);
});

test("어긋난 장을 앞 장의 끝 자리에 잇는다", () => {
  const show = walkTo(threeActs(), -3, 1);
  expect([0, 1, 2].map((i) => isJoined(show, i))).toEqual([true, false, true]);
  const fixed = startFromBefore(show, 1);
  expect(fixed.acts[1].starts.a).toEqual({ x: -3, y: 1 });
  expect(isJoined(fixed, 1)).toBe(true);
});

test("마지막 한 장은 지울 수 없다", () => {
  const show = addAct(showWith([]), "act2");
  expect(removeAct(show, 0).acts.map((a) => a.id)).toEqual(["act2"]);
  expect(removeAct(showWith([]), 0)).toEqual(showWith([]));
});

test("장의 순서를 바꿔도 장의 내용은 그대로다", () => {
  const base = addAct(addAct(showWith([move("m", "a", 0, 1)]), "act2"), "act3");
  const order = (from, to) => moveAct(base, from, to).acts.map((a) => a.id);
  expect(order(0, 2)).toEqual(["act2", "act3", "act1"]);
  expect(order(2, 0)).toEqual(["act3", "act1", "act2"]);
  expect(moveAct(base, 1, 1)).toEqual(base);
  expect(moveAct(base, 0, 2).acts[2]).toBe(base.acts[0]);
});

const spots = (show, t) => ["a", "b"].map((id) => positionAt(show.acts[0], id, t, stage));

test("그룹을 풀어도 모든 순간의 자리가 같다", () => {
  const free = ungroup(dance, "g");
  expect(free.groups).toEqual([]);
  expect(free.acts[0].items.map((i) => i.id).sort()).toEqual(["g-1-a", "g-1-b", "g-2-a", "g-2-b", "solo"]);
  for (const t of [0, 0.5, 1, 2, 2.5, 3, 3.5, 4]) expect(spots(free, t)).toEqual(spots(dance, t));
});

test("고른 사람이 구성원과 똑같을 때만 그룹이다", () => {
  expect(groupOf(dance, ["b", "a"], null).id).toBe("g");
  expect(groupOf(dance, ["a"], null)).toBe(null);
});

test("이름과 인원을 읽는다", () => {
  expect(parseNames("민수, 앙상블 10명,, 코러스 1명")).toEqual([
    { name: "민수", count: 1 }, { name: "앙상블", count: 10 }, { name: "코러스", count: 1 },
  ]);
  expect(parseNames("댄서 99명")).toEqual([{ name: "댄서", count: 40 }]);
});

test("앙상블 10명은 번호를 달고 한 그룹이 된다", () => {
  const show = addEnsemble(showWith([]), { groupId: "g", name: "앙상블", count: 10 });
  expect(show.groups[0].memberIds).toHaveLength(10);
  expect(show.people[2]).toEqual({ id: "g-1", name: "앙상블 1", mark: "1", color: show.groups[0].color });
});

test("가장 작은 무대에서도 40명이 무대 안의 서로 다른 자리에 선다", () => {
  const small = showWith([], { stage: { width: 3, depth: 3 } });
  const { starts } = addEnsemble(small, { groupId: "g", name: "댄서", count: 40 }).acts[0];
  const spots40 = Object.entries(starts).filter(([id]) => id.startsWith("g-")).map(([, p]) => p);
  expect(new Set(spots40.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`)).size).toBe(40);
  expect(spots40.every((p) => Math.abs(p.x) <= 1.5 && p.y >= 0 && p.y <= 3)).toBe(true);
});

test("구성원을 바꿔도 이미 만든 막대는 그대로다", () => {
  const items = [groupMove("m", "g", ["a", "b"], 0, 1, [0, 0], [1, 0])];
  const people = [...showWith([]).people, { id: "c", name: "가은", color: "#2f855a" }];
  const show = showWith(items, { people, groups: [{ id: "g", name: "앙상블", color: "#475063", memberIds: ["a", "b"] }] });
  const next = setMembers(show, "g", ["a", "b", "c"]);
  expect(next.groups[0].memberIds).toEqual(["a", "b", "c"]);
  expect(next.acts[0].items[0].memberIds).toEqual(["a", "b"]);
  expect(setMembers(show, "g", ["a"])).toBe(show);
});

test("배역을 지우면 막대와 시작 자리가 사라지고 빈틈이 메워진다", () => {
  const show = removePerson(showWith([move("m1", "a", 0, 1), line("l", "b", 1, 1)]), "a");
  expect(show.people.map((p) => p.id)).toEqual(["b"]);
  expect(show.acts[0].starts).toEqual({ b: { x: 7, y: 6 } });
  expect(times(show.acts[0].items)).toEqual({ l: 0 });
});

test("한 명만 남은 그룹은 풀리고 움직임은 남는다", () => {
  const show = removePerson(dance, "a");
  expect(show.groups).toEqual([]);
  expect(show.acts[0].items.every((i) => i.personId === "b")).toBe(true);
  expect(positionAt(show.acts[0], "b", 9, stage)).toEqual({ x: 5, y: 4 });
});

test("세 명 중 한 명을 지우면 그룹 막대에서도 빠진다", () => {
  const three = showWith([groupMove("m", "g", ["a", "b", "c"], 0, 1, [0, 0], [1, 0])], {
    people: ["a", "b", "c"].map((id) => ({ id, name: id, color: "#475063" })),
    groups: [{ id: "g", name: "앙상블", color: "#475063", memberIds: ["a", "b", "c"] }],
  });
  const show = removePerson(three, "c");
  expect(show.groups[0].memberIds).toEqual(["a", "b"]);
  expect(show.acts[0].items[0].memberIds).toEqual(["a", "b"]);
});

test("대도구는 무대, 윙, 백스테이지에 놓는다", () => {
  const show = addSetPiece(showWith([]), 0, { id: "p", name: "나무", shape: "box", x: 0, y: 20, w: 2, d: 1, angle: 0 });
  expect(show.acts[0].setPieces).toEqual([{ id: "p", name: "나무", shape: "box", x: 0, y: 10, w: 2, d: 1, angle: 0 }]);
  expect(updateSetPiece(show, 0, "p", { x: 9, y: 9 }).acts[0].setPieces[0]).toMatchObject({ id: "p", name: "나무", x: 8, y: 9, w: 2 });
});

test("이름을 바꾸면 앙상블 번호 대신 새 이름이 보인다", () => {
  const show = renamePerson(addEnsemble(showWith([]), { groupId: "g", name: "앙상블", count: 2 }), "g-1", " 하늘 ");
  expect(show.people[2]).toEqual({ id: "g-1", name: "하늘", color: show.groups[0].color });
  expect(renamePerson(show, "g-1", " ")).toBe(show);
});
test("대도구 이름을 바꾸고 지운다", () => {
  const show = updateSetPiece(addSetPiece(showWith([]), 0, { id: "p", name: "나무", x: 0, y: 4 }), 0, "p", { name: "의자" });
  expect(show.acts[0].setPieces[0].name).toBe("의자");
  expect(removeSetPiece(show, 0, "p").acts[0].setPieces).toEqual([]);
});
test("모델이 만든 공연은 저장하고 다시 읽을 수 있다", () => {
  const show = addAct(removePerson(addEnsemble(dance, { groupId: "e", name: "댄서", count: 3 }), "e-2"), "act2");
  const values = {};
  const storage = { getItem: (k) => values[k] ?? null, setItem: (k, v) => { values[k] = v; } };
  saveShow(storage, show, 1);
  expect(loadShows(storage, 2)).toEqual({ shows: [{ ...show, updatedAt: 1 }], problem: null });
});

test("앙상블을 한 번에 지우면 그룹과 그 막대도 사라진다", () => {
  const items = [groupMove("gm", "g", ["a", "b"], 0, 1, [0, 0], [1, 0])];
  const show = addPeople(showWith(items, { groups: [{ id: "g", name: "앙상블", color: "#475063", memberIds: ["a", "b"] }] }), [{ id: "c", name: "민수" }]);
  const left = removePeople(show, ["a", "b"]);
  expect(left.people.map((p) => p.id)).toEqual(["c"]);
  expect(left.groups).toEqual([]);
  expect(left.acts[0].items).toEqual([]);
  expect(Object.keys(left.acts[0].starts)).toEqual(["c"]);
});

test("배역과 함께 사라질 막대를 모든 장에서 센다. 남는 사람과 함께 가는 이동은 세지 않는다", () => {
  const items = [line("l1", "a", 0, 1), move("m1", "a", 1, 1), line("l2", "b", 2, 1), groupMove("gm", "g", ["a", "b"], 3, 1, [0, 0], [1, 0])];
  const one = showWith(items, { groups: [{ id: "g", name: "앙상블", color: "#475063", memberIds: ["a", "b"] }] });
  const show = { ...one, acts: [one.acts[0], { ...one.acts[0], id: "act2", items: [line("l3", "a", 0, 1)] }] };
  expect(ownItems(show, ["a"]).map((i) => i.id)).toEqual(["l1", "m1", "l3"]);
  expect(ownItems(show, ["a", "b"]).map((i) => i.id)).toEqual(["l1", "m1", "l2", "gm", "l3"]); // 둘 다 지우면 함께 가는 이동도 사라진다
});

test("그룹은 두 명부터 만들고, 아무도 고르지 않았으면 그룹이 아니다", () => {
  const show = showWith([]);
  expect(addGroup(show, { id: "g", name: "빈 그룹", memberIds: [] })).toBe(show);
  expect(addGroup(show, { id: "g", name: "혼자", memberIds: ["a"] })).toBe(show);
  expect(groupOf({ groups: [{ id: "g", memberIds: [] }] }, [], "g")).toBe(null); // 전에 생긴 빈 그룹
});

const nearest = (starts) => {
  const spots = Object.values(starts);
  return Math.min(...spots.flatMap((p, i) => spots.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
};

test("배역을 지우고 새로 넣어도 남은 사람과 자리와 색이 겹치지 않는다", () => {
  const three = addPeople(showWith([], { people: [], acts: [{ id: "act1", starts: {}, setPieces: [], items: [] }] }), ["c", "d", "e"].map((id) => ({ id, name: id })));
  const show = addPeople(removePerson(three, "c"), [{ id: "f", name: "f" }]);
  expect(nearest(show.acts[0].starts)).toBeGreaterThan(0.5);
  expect(new Set(show.people.map((p) => p.color)).size).toBe(3);
});

test("배역을 40명 넣어도 같은 자리에 서지 않는다", () => {
  const show = addPeople(showWith([]), Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, name: `p${i}` })));
  expect(nearest(show.acts[0].starts)).toBeGreaterThan(0.3);
});

test("앙상블을 지우고 새로 넣어도 남은 앙상블과 자리와 색이 겹치지 않는다", () => {
  const add = (show, groupId) => addEnsemble(show, { groupId, name: groupId, count: 5 });
  const two = add(add(showWith([]), "g"), "h");
  const show = add(removePeople(two, two.groups[0].memberIds), "i");
  expect(nearest(show.acts[0].starts)).toBeGreaterThan(0.3);
  expect(show.groups[0].color).not.toBe(show.groups[1].color);
});

test("무대 폭을 바꿔도 윙에서 들어온 그룹은 비율에 맞는 자리에 도착한다", () => {
  const show = showWith([groupMove("gm", "g", ["a", "b"], 0, 1, [0, 0], [8, 0])], { groups: [{ id: "g", name: "앙상블", color: "#475063", memberIds: ["a", "b"] }] });
  show.acts[0].starts.b = { x: -7, y: 4 };
  const next = resizeStage(show, { width: 24, depth: 8 });
  expect(["a", "b"].map((id) => positionAt(next.acts[0], id, 1, next.stage))).toEqual([{ x: 2, y: 6 }, { x: 2, y: 4 }]); // 상수 1m는 상수 2m로
});
