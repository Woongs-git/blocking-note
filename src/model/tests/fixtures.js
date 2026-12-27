// 테스트에서 함께 쓰는 공연과 막대
export const stage = { width: 12, depth: 8 };
export const path = (...pts) => pts.map(([x, y]) => ({ x, y }));
export const move = (id, personId, t, d, ...pts) => ({
  id, type: "move", personId, t, d, memo: "", path: path(...(pts.length ? pts : [[0, 0], [1, 0]])),
});
export const line = (id, personId, t, d, text = id) => ({ id, type: "line", personId, t, d, text });
export const groupMove = (id, groupId, memberIds, t, d, ...pts) => ({
  id, type: "move", groupId, memberIds, t, d, memo: "", path: path(...pts),
});
export const times = (items) => Object.fromEntries(items.map((i) => [i.id, i.t]));
export const showWith = (items, more = {}) => ({
  id: "s1", title: "햄릿", updatedAt: 0, stage, staff: [], groups: [],
  people: [{ id: "a", name: "민수", color: "#c94a2c" }, { id: "b", name: "지영", color: "#3f69b0" }],
  acts: [{ id: "act1", starts: { a: { x: -7, y: 6 }, b: { x: 7, y: 6 } }, setPieces: [], items }],
  ...more,
});


// 두 명이 그룹으로 움직이고, 한 명이 빠져나왔다가, 다시 함께 가는 장면
const groupItems = [
  groupMove("g-1", "g", ["a", "b"], 0, 2, [0, 0], [4, -2]),
  move("solo", "a", 2, 1, [2, 4], [2, 1]),
  groupMove("g-2", "g", ["a", "b"], 3, 1, [0, 0], [1, 0]),
];

export const dance = showWith(groupItems, { groups: [{ id: "g", name: "앙상블", color: "#475063", memberIds: ["a", "b"] }] });

dance.acts[0].starts = { a: { x: -2, y: 6 }, b: { x: 0, y: 6 } };
