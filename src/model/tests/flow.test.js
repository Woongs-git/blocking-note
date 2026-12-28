import { expect, test } from "vitest";
import { move, line, times, dance } from "./fixtures.js";
import { insertItems, talkTime, stopAfter, stopBefore, resizeItem, movesAtLine, insertAtLine, sameWords, snapTime, replaceItems, redrawTargets, lineLength, playTime, nextSpeed, speedText, moveItem, moveItems, removeItem, gapsOf } from "../flow/flow.js";

const add = (items, at, ...added) => {
  const result = insertItems(items, added.map(({ t, ...rest }) => rest), at);
  return { ...times(result.items), now: result.now };
};

test("그린 차례대로 이어진다", () => {
  expect(add([], 0, move("m1", "a", 0, 2))).toEqual({ m1: 0, now: 2 });
  expect(add([move("m1", "a", 0, 2)], 2, move("m2", "a", 0, 1))).toEqual({ m1: 0, m2: 2, now: 3 });
});

test("다른 사람은 동시에, 지금은 더 긴 쪽의 끝으로", () => {
  expect(add([move("m1", "a", 0, 2)], 0, move("m2", "b", 0, 1))).toEqual({ m1: 0, m2: 0, now: 2 });
});

test("말하면서 걸을 수 있다", () => {
  expect(add([move("m1", "a", 0, 2)], 0, line("l1", "a", 0, 1))).toEqual({ m1: 0, l1: 0, now: 2 });
});

test("자기 막대와 부딪히면 뒤를 모두 민다", () => {
  const items = [move("m1", "a", 0, 2), move("m2", "b", 2, 2)];
  expect(add(items, 0, move("n", "a", 0, 1))).toEqual({ n: 0, m1: 1, m2: 3, now: 1 });
});

test("자기 막대의 한가운데면 그 막대가 끝난 뒤에", () => {
  const items = [move("m1", "a", 0, 2), move("m2", "b", 2, 1)];
  expect(add(items, 1, move("n", "a", 0, 1))).toEqual({ m1: 0, m2: 2, n: 2, now: 3 });
});

test("빈 시간 안에 넣으면 모자란 만큼만 민다", () => {
  const items = [move("m1", "a", 0, 1), move("m2", "b", 3, 1)];
  expect(add(items, 1, move("n", "a", 0, 1))).toEqual({ m1: 0, m2: 3, n: 1, now: 2 });
  expect(add(items, 1, move("n", "a", 0, 3))).toEqual({ m1: 0, m2: 4, n: 1, now: 4 });
});

test("가까운 끝에 딱 붙는다", () => {
  const items = [move("m1", "a", 0, 2)];
  expect(snapTime(items, 2.1, {})).toBe(2);
  expect(snapTime(items, 2.5, {})).toBe(2.5);
  expect(snapTime(items, 0.95, { length: 1 })).toBe(1);
});

test("길이가 바뀌면 뒤도 그만큼 움직인다", () => {
  const items = [move("m1", "a", 0, 2), move("m2", "b", 3, 1)];
  const longer = replaceItems(items, [{ ...items[0], d: 4 }]);
  expect({ ...times(longer.items), now: longer.now }).toEqual({ m1: 0, m2: 5, now: 4 });
  expect(times(replaceItems(items, [{ ...items[0], d: 1 }]).items)).toEqual({ m1: 0, m2: 2 });
});

test("함께 가던 더 긴 막대가 있으면 뒤는 그대로", () => {
  const items = [move("m1", "a", 0, 2), move("m2", "b", 0, 3), move("m3", "a", 3, 1)];
  expect(times(replaceItems(items, [{ ...items[0], d: 1 }]).items)).toEqual({ m1: 0, m2: 0, m3: 3 });
});

test("다시 그리기와 함께 그리기를 가린다", () => {
  const items = [move("m1", "a", 0, 2), move("m2", "b", 0, 3), move("m3", "a", 3, 1)];
  expect(redrawTargets(items, ["a", "b"], "m1").map((i) => i.id)).toEqual(["m1", "m2"]);
  expect(redrawTargets(items, ["b"], "m3")).toBe(null);
  expect(redrawTargets(items, ["a"], null)).toBe(null);
});

test("대사 막대는 글이 길수록 길다", () => {
  expect(lineLength("네")).toBe(1.3);
  expect(lineLength("1234567890")).toBe(2.5);
  expect(lineLength("가".repeat(20))).toBe(4.5);
  expect(lineLength("가".repeat(100))).toBeCloseTo(8.1); // 약 6초. 긴 대사는 조금만 더 길어진다
});

test("음향·조명끼리는 겹치지 않고, 대사와는 겹친다", () => {
  const items = [line("fx1", null, 0, 2), line("l1", "a", 0, 1)];
  const result = insertItems(items, [line("fx2", null, 0, 1)], 0).items;
  expect(times(result)).toEqual({ fx2: 0, fx1: 1, l1: 1 });
});

test("재생은 끝에서 멈춘다", () => {
  expect(playTime(1, 1000, 9)).toEqual({ now: 2.3, done: false });
  expect(playTime(1, 60000, 9)).toEqual({ now: 9, done: true });
});

test("두 배로 재생하면 같은 시간에 두 배를 간다", () => {
  expect(playTime(1, 1000, 9, 2)).toEqual({ now: 3.6, done: false });
});

test("절반 빠르기로 가면 같은 시간에 반만 가고, 끝에서 멈춘다", () => {
  expect(playTime(1, 1000, 9, 0.5)).toEqual({ now: 1.65, done: false });
  expect(playTime(1, 60000, 9, 0.5)).toEqual({ now: 9, done: true });
});

test("절반 빠르기일 때도 무엇을 하는 중인지 알려 준다", () => {
  expect(speedText(1)).toBe("재생 중");
  expect(speedText(0.5)).toBe("0.5배속 재생 중");
});

test("빠르기 버튼은 누를 때마다 2, 3, 4배로 빨라지고, 절반을 거쳐 보통으로 돌아온다", () => {
  const seen = [1];
  for (let i = 0; i < 5; i += 1) seen.push(nextSpeed(seen.at(-1)));
  expect(seen).toEqual([1, 2, 3, 4, 0.5, 1]);
  expect(speedText(4)).toBe("4배속 재생 중");
});

const row = [move("m1", "a", 0, 1), move("m2", "b", 1, 1), move("m3", "a", 2, 1)];

test("오른쪽으로 조금 끌면 앞에 빈 시간이 생긴다", () => {
  expect(times(moveItem(row, "m3", 3).items)).toEqual({ m1: 0, m2: 1, m3: 3 });
});

test("왼쪽으로 끌면 동시에 하고 빈틈은 메워진다", () => {
  expect(times(moveItem(row, "m2", 0).items)).toEqual({ m1: 0, m2: 0, m3: 1 });
});

test("다른 막대를 지나치면 차례가 바뀐다", () => {
  expect(times(moveItem(row, "m1", 2).items)).toEqual({ m2: 0, m1: 1, m3: 2 });
});

test("지우면 빈틈이 메워진다", () => {
  expect(times(removeItem(row, "m2"))).toEqual({ m1: 0, m3: 1 });
});

test("원래 있던 빈 시간은 남는다", () => {
  const items = [move("m1", "a", 0, 1), move("m2", "b", 2, 1), move("m3", "a", 3, 1)];
  expect(times(removeItem(items, "m2"))).toEqual({ m1: 0, m3: 2 });
});

test("함께 하던 막대가 있으면 지워도 뒤가 당겨지지 않는다", () => {
  const items = [move("m1", "a", 0, 2), move("m2", "b", 0, 2), move("m3", "a", 2, 1)];
  expect(times(removeItem(items, "m2"))).toEqual({ m1: 0, m3: 2 });
});

test("빈 시간을 찾는다", () => {
  expect(gapsOf([move("m1", "a", 1, 1), move("m2", "b", 4, 1)])).toEqual([{ from: 0, to: 1 }, { from: 2, to: 4 }]);
  expect(gapsOf([])).toEqual([]);
});

test("구성원의 이동은 그룹의 이동과 겹치지 않는다", () => {
  const result = insertItems([dance.acts[0].items[0]], [move("n", "b", 0, 1)], 1);
  expect(times(result.items)).toEqual({ "g-1": 0, n: 2 });
});

test("앞의 빈 시간으로 당겨도 다른 막대는 그대로다", () => {
  const items = [move("m1", "a", 0, 1), move("m2", "b", 3, 1), move("m3", "a", 4, 1)];
  expect(times(moveItem(items, "m2", 2).items)).toEqual({ m1: 0, m2: 2, m3: 4 });
});

// 대본처럼 빈틈없이 이어진 대사 넷
const lines = [line("l1", "a", 0, 1), line("l2", "b", 1, 1), line("l3", "a", 2, 1), line("l4", "b", 3, 1)];

test("앞 대사에 긴 길을 넣어도 그 대사는 그대로, 부딪힌 이동부터 밀린다", () => {
  const items = [...lines, move("m3", "b", 2, 1)];
  expect(add(items, 0, move("n", "b", 0, 2.5))).toEqual({ n: 0, l1: 0, l2: 1, l3: 2.5, m3: 2.5, l4: 3.5, now: 2.5 });
});

test("길을 짧게 다시 그려도 대사의 차례와 때는 그대로다", () => {
  const items = [...lines, move("m", "b", 0, 2.5)];
  const shorter = replaceItems(items, [{ ...items[4], d: 1.5 }]).items;
  expect(times(shorter)).toEqual({ l1: 0, m: 0, l2: 1, l3: 2, l4: 3 });
});

test("대사가 길어지면 긴 이동과 함께여도 다음 대사가 밀린다", () => {
  const items = [...lines, move("m", "b", 0, 4)];
  const longer = replaceItems(items, [{ ...lines[0], d: 2 }]).items;
  expect(times(longer)).toEqual({ l1: 0, m: 0, l2: 2, l3: 3, l4: 4 });
});

test("대사에 붙은 길: 다시 그릴 이동과, 출발할 수 있는 때를 찾는다", () => {
  const items = [...lines, move("m1", "b", 0, 1.5), move("m2", "a", 1, 1)];
  expect(movesAtLine(items, ["a"], 1)).toEqual({ old: [items[5]], at: 1 });
  expect(movesAtLine(items, ["b"], 1)).toEqual({ old: [], at: 1.5 }); // b는 아직 앞의 이동 중
});

test("대사에 붙은 길을 짧게 다시 그리면, 밀렸던 뒤가 돌아온다", () => {
  const items = [...lines, move("m1", "b", 0, 1), move("m3", "b", 2, 1)];
  const redraw = (now, d) => insertAtLine(now, now.filter((i) => i.id === "m1"), [move("m1", "b", 0, d)], 0);
  const long = redraw(items, 4);
  expect(times(long)).toEqual({ l1: 0, m1: 0, l2: 1, l3: 4, m3: 4, l4: 5 });
  expect(times(redraw(long, 1))).toEqual({ l1: 0, m1: 0, l2: 1, l3: 2, m3: 2, l4: 3 });
});

test("함께 하는 같은 말을 한 묶음으로 찾는다", () => {
  const items = [line("x", "a", 0, 1, "잠깐"), line("y", "b", 0, 1, "잠깐"), line("z", "c", 0, 1, "왜")];
  expect(sameWords(items, items[0], ["a", "b"]).map((i) => i.id)).toEqual(["x", "y"]);
  expect(sameWords(items, items[0], ["a"]).map((i) => i.id)).toEqual(["x"]);
  expect(sameWords(items, items[0], ["a", "c"])).toEqual([]);
});

test("지문을 짧게 줄이면 다음 대사가 당겨지고, 함께 시작한 이동은 이어진다", () => {
  const items = [line("note", null, 0, 4), move("m", "a", 0, 3), line("l1", "b", 4, 1), line("l2", "a", 5, 1)];
  const result = resizeItem(items, "note", 1);
  expect(times(result)).toEqual({ note: 0, m: 0, l1: 1, l2: 2 });
  expect(result.find((i) => i.id === "m").d).toBe(3);
});

test("줄여도 그 사람의 다음 이동은 앞의 이동이 끝나야 시작하고, 대사와 떨어지지 않는다", () => {
  const items = [line("note", null, 0, 4), move("m1", "a", 0, 3), line("l1", "a", 4, 1), move("m2", "a", 4, 1)];
  expect(times(resizeItem(items, "note", 1))).toEqual({ note: 0, m1: 0, l1: 3, m2: 3 });
});

test("대사에 붙은 이동을 늘려도 다음 대사는 그대로다", () => {
  const items = [...lines, move("m", "b", 0, 1)];
  const longer = resizeItem(items, "m", 2.5);
  expect(times(longer)).toEqual({ l1: 0, m: 0, l2: 1, l3: 2, l4: 3 });
  expect(longer.find((i) => i.id === "m").d).toBe(2.5);
});

test("함께 하는 같은 말은 길이도 함께 바뀌고, 너무 짧아지지 않는다", () => {
  const items = [line("x", "a", 0, 2, "잠깐"), line("y", "b", 0, 2, "잠깐"), line("z", "a", 2, 1)];
  const result = resizeItem(items, "x", 0);
  expect(result.map((i) => i.d)).toEqual([0.5, 0.5, 1]);
  expect(times(result)).toEqual({ x: 0, y: 0, z: 0.5 });
});

test("다음과 이전은 대사나 이동이 시작하는 곳으로 바로 간다", () => {
  const items = [line("l1", "a", 0, 2), move("m1", "a", 0, 1), move("m2", "b", 2, 1), line("l2", "b", 2, 3), move("m3", "a", 3, 1)];
  expect([0, 2, 3, 5].map((t) => stopAfter(items, t))).toEqual([2, 3, 5, null]); // 맨 끝은 마지막 이동이 끝난 자리
  expect([5, 3, 2, 0].map((t) => stopBefore(items, t))).toEqual([3, 2, 0, null]);
  expect([stopAfter(items, 1.2), stopBefore(items, 1.2)]).toEqual([2, 0]); // 재생하는 도중
  expect([stopAfter([], 0), stopBefore([], 0)]).toEqual([null, null]);
});

test("여러 막대를 함께 옮기면 서로의 간격이 그대로다. 맨 앞이 0보다 앞으로 가지 않는다", () => {
  const items = [move("a1", "a", 1, 2), move("b1", "b", 2, 2), move("b2", "b", 8, 1)];
  expect(times(moveItems(items, ["a1", "b1"], 3).items)).toEqual({ a1: 4, b1: 5, b2: 8 });
  const front = moveItems(items, ["a1", "b1"], -5);
  expect(times(front.items)).toEqual({ a1: 0, b1: 1, b2: 8 });
  expect(front.now).toBe(0);
});

test("함께 옮긴 막대가 앞의 같은 사람 막대에 막히면 모두 거기서 멈추고, 뒤의 막대에 닿으면 뒤의 것이 비킨다", () => {
  const items = [move("a0", "a", 0, 2), move("a1", "a", 4, 1), move("b1", "b", 5, 1), move("b2", "b", 7, 2), move("b3", "b", 9, 1)];
  expect(times(moveItems(items, ["a1", "b1"], -3).items)).toEqual({ a0: 0, a1: 2, b1: 3, b2: 7, b3: 9 });
  expect(times(moveItems(items, ["a1", "b1"], 1.5).items)).toEqual({ a0: 0, a1: 5.5, b1: 6.5, b2: 7.5, b3: 9.5 });
});

test("비키는 막대가 함께 옮긴 막대들 사이에 끼어도 간격은 그대로다", () => {
  const items = [move("a1", "a", 0, 1), move("a2", "a", 2, 1), move("a3", "a", 5, 2)];
  expect(times(moveItems(items, ["a1", "a2"], 5).items)).toEqual({ a1: 5, a2: 7, a3: 8 });
});

test("함께 끈 막대는 아무리 많이 끌어도 같은 사람의 앞 막대를 뛰어넘지 않는다", () => {
  const items = [move("a1", "a", 0, 2), move("a2", "a", 5, 2), move("b1", "b", 5, 1)];
  expect(times(moveItems(items, ["a2", "b1"], -5).items)).toEqual({ a1: 0, a2: 2, b1: 2 });
  expect(moveItems([move("a1", "a", 0, 0.5), move("a2", "a", 0.5, 4)], ["a2"], -0.5).now).toBe(0.5); // Shift+←
});

test("막대가 천 개가 넘어도 금방 정리한다", () => {
  const items = Array.from({ length: 1200 }, (_, i) => line(`l${i}`, i % 2 ? "a" : "b", i, 1));
  const start = performance.now();
  expect(items.reduce((rest, i) => removeItem(rest, i.id), items)).toEqual([]);
  expect(performance.now() - start).toBeLessThan(3000); // 고치기 전에는 7초가 넘었다
});

test("길을 그린 직후에 그 사람이 하는 대사는 걷기 시작할 때 시작한다", () => {
  const before = [move("old", "a", 0, 2)];
  const items = [...before, move("new", "a", 2, 3)];
  expect(talkTime(before, items, ["a"], 5)).toBe(2);
  expect(times(insertItems(items, [line("L", "a", 0, 2)], 2).items)).toEqual({ old: 0, new: 2, L: 2 }); // 이동을 밀지 않는다
  expect(talkTime(before, items, ["b"], 5)).toBe(5); // 다른 사람의 대사
  expect(talkTime(before, items, [], 5)).toBe(5); // 지문과 음향·조명
  expect(talkTime(before, items, ["a"], 2)).toBe(2); // "지금"이 이미 출발하는 때다
  expect(talkTime(before, items, ["a"], 1)).toBe(1); // "지금"을 앞으로 옮겼다
});

test("걷는 동안 하는 대사가 이미 있으면 그 뒤에 넣는다", () => {
  const items = [move("m", "a", 0, 3), line("L", "a", 0, 2)];
  expect(talkTime([items[1]], items, ["a"], 3)).toBe(3);
});

test("함께 말하는 사람들이 모두 함께 출발했을 때만 걸으면서 말한다", () => {
  const items = [move("m1", "a", 0, 2), move("m2", "b", 0, 2)];
  expect(talkTime([], items, ["a", "b"], 2)).toBe(0);
  expect(talkTime([items[1]], items, ["a", "b"], 2)).toBe(2); // b는 방금 그린 길이 아니다
});
