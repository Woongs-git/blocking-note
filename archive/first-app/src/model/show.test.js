import { expect, test } from "vitest";
import { path, sample } from "./fixtures.js";
import {
  addLine, addMoves, addPerson, addSetPiece, createShow, editCue, moveCue, positionAt, removeCue, removeMove,
  removePerson, removeSetPiece, renamePerson, setStarts, shownPath, updateSetPiece, validSelection,
} from "./show.js";

test("시작 자리를 바꿔도 원본은 그대로다", () => {
  const show = createShow();
  expect(setStarts(show, { me: { x: -5, y: 2 } }).people[0].start).toEqual({ x: -5, y: 2 });
  expect(show.people[0].start).toEqual({ x: -11, y: 4 });
});

test("첫 길을 그리면 첫 줄이 생긴다", () => {
  const me = path([5, 4], [8, 4]);
  const first = addMoves(createShow(), null, { me }, "n1");
  expect(first.cueId).toBe("n1");
  expect(first.show.cues).toEqual([{ id: "n1", line: "", speakerId: null, memo: "", moves: { me: { path: me } } }]);
});

test("아직 안 움직인 줄이면 그 줄에, 이미 움직였으면 바로 뒤 새 줄에 넣는다", () => {
  expect(addMoves(sample, "c3", { me: path([5, 4], [8, 4]) }, "n1").cueId).toBe("c3");
  const mid = addMoves(sample, "c1", { me: path([0, 4], [0, 8]) }, "n1");
  expect(mid.cueId).toBe("n1");
  expect(mid.show.cues.map((c) => c.id)).toEqual(["c1", "n1", "c2", "c3"]);
  expect(sample.cues).toHaveLength(3);
});

test("안 움직인 사람은 마지막으로 간 곳에 서 있다", () => {
  expect(positionAt(sample, "me", null)).toEqual({ x: -11, y: 4 });
  expect(positionAt(sample, "me", "c3")).toEqual({ x: 5, y: 4 });
  expect(shownPath(sample, "me", "c3")).toBeNull();
});

test("중간에 동선이 끼어들어도 뒷길이 이어진다", () => {
  const mid = addMoves(sample, "c1", { me: path([0, 4], [0, 8]) }, "n1");
  expect(shownPath(mid.show, "me", "c2")).toEqual(path([0, 8], [2, 8], [5, 4]));
});

test("한 사람의 길만 지우면 앞 자리에 그대로 서고, 줄은 남는다", () => {
  const erased = removeMove(sample, "c2", "me");
  expect(positionAt(erased, "me", "c2")).toEqual({ x: 0, y: 4 });
  expect(erased.cues).toHaveLength(3);
  expect(sample.cues[1].moves.me).toBeDefined();
});

test("대사가 없는 줄에 적으면 그 줄에 붙는다", () => {
  const attached = addLine(sample, "c2", "  어디 가  ", "n1", { speakerId: "me" });
  expect(attached.cueId).toBe("c2");
  expect(attached.show.cues[1]).toMatchObject({ line: "어디 가", speakerId: "me" });
  expect(attached.show.cues[1].moves).toEqual(sample.cues[1].moves); // 그린 길은 그대로
  expect(attached.show.cues).toHaveLength(3);
});

test("이미 대사가 있으면 바로 뒤에 새 줄이 생긴다", () => {
  const inserted = addLine(sample, "c1", "잠깐", "n1");
  expect(inserted.cueId).toBe("n1");
  expect(inserted.show.cues.map((c) => c.id)).toEqual(["c1", "n1", "c2", "c3"]);
  expect(addLine(createShow(), null, "5·6·7·8", "n1").show.cues[0]).toMatchObject({ line: "5·6·7·8", speakerId: null });
});

test("새 줄에 적으면 앞의 이동은 대사 없이 남고, 새 줄은 제자리다", () => {
  const apart = addLine(sample, "c2", "가지 마", "n1", { speakerId: "me", newRow: true });
  expect(apart.show.cues.map((c) => c.id)).toEqual(["c1", "c2", "n1", "c3"]);
  expect(apart.show.cues[1].line).toBe("");
  expect(shownPath(apart.show, "me", "n1")).toBeNull();
});

test("빈칸만 적으면 아무 일도 없다", () => {
  expect(addLine(sample, "c1", "   ", "n1")).toEqual({ show: sample, cueId: "c1" });
});

const two = addPerson(sample, "민수", "a1");

test("새 사람은 상수 윙에 겹치지 않게 서고, 색이 서로 다르다", () => {
  expect(two.people[1]).toMatchObject({ id: "a1", name: "민수", start: { x: 11, y: 8 } });
  const three = addPerson(two, " 지영 ", "a2");
  expect(three.people[2]).toMatchObject({ name: "지영", start: { x: 11, y: 6 } });
  expect(new Set(three.people.map((p) => p.color)).size).toBe(3);
});

test("이름이 빈칸이면 추가하거나 바꾸지 않는다", () => {
  expect(addPerson(sample, "  ", "a1")).toBe(sample);
  expect(renamePerson(two, "a1", "  ")).toBe(two);
  expect(renamePerson(two, "a1", " 철수 ").people[1].name).toBe("철수");
});

test("두 사람의 길은 같은 줄에 함께 들어간다", () => {
  const minsu = addMoves(two, "c3", { a1: path([11, 8], [4, 2]) }, "n1");
  const both = addMoves(minsu.show, "c3", { me: path([5, 4], [8, 4]) }, "n1");
  expect(both.cueId).toBe("c3");
  expect(Object.keys(both.show.cues[2].moves).sort()).toEqual(["a1", "me"]);
});

test("사람을 지우면 동선은 모두 사라지고, 대사는 이름만 빠진 채 남는다", () => {
  const moved = addMoves(two, "c3", { a1: path([11, 8], [4, 2]) }, "n1").show;
  const said = addLine(moved, "c3", "나 여기 있어", "n1", { speakerId: "a1" }).show;
  const gone = removePerson(said, "a1");
  expect(gone.people.map((p) => p.id)).toEqual(["me"]);
  expect(gone.cues[2].moves).toEqual({});
  expect(gone.cues[3]).toMatchObject({ line: "나 여기 있어", speakerId: null });
  expect(gone.cues[0]).toMatchObject({ speakerId: "me", moves: sample.cues[0].moves }); // 나의 것은 그대로
});

test("마지막 한 명은 지울 수 없다", () => {
  expect(removePerson(sample, "me")).toBe(sample);
});

test("고른 사람이나 줄이 없어지면 남은 것을 고른다", () => {
  expect(validSelection(sample, { focusId: "a1", picked: ["a1"], cueId: "없음" }))
    .toEqual({ focusId: "me", picked: ["me"], cueId: "c3" });
  const fine = { focusId: "a1", picked: ["a1"], cueId: null };
  expect(validSelection(two, fine)).toEqual(fine);
});

test("여덟 명을 추가해도 시작 자리가 겹치지 않는다", () => {
  let show = createShow();
  for (let i = 1; i <= 8; i++) show = addPerson(show, `앙상블${i}`, `a${i}`);
  expect(new Set(show.people.map((p) => `${p.start.x},${p.start.y}`)).size).toBe(9);
});

test("함께 고른 사람 중 한 명이라도 이미 움직였으면 모두 새 줄로 간다", () => {
  const crew = addPerson(two, "지영", "a2");
  const solo = addMoves(crew, "c3", { a1: path([11, 8], [4, 2]) }, "n1").show;
  const group = addMoves(solo, "c3", { a1: path([4, 2], [2, 2]), a2: path([11, 6], [9, 6]) }, "n2");
  expect(group.cueId).toBe("n2");
  expect(Object.keys(group.show.cues[3].moves)).toEqual(["a1", "a2"]);
});

test("대사, 메모, 말하는 사람을 고친다", () => {
  expect(editCue(sample, "c1", { memo: " 천천히 " }).cues[0]).toMatchObject({ line: "여기야!", memo: "천천히", speakerId: "me" });
  expect(editCue(two, "c1", { speakerId: "a1" }).cues[0]).toMatchObject({ line: "여기야!", speakerId: "a1" });
  expect(editCue(sample, "c1", { line: " " }).cues[0]).toMatchObject({ line: "", speakerId: null }); // 대사가 없으면 말하는 사람도 없다
});

test("줄의 순서를 바꾼다. 끝에서는 그대로다", () => {
  expect(moveCue(sample, "c2", -1).cues.map((c) => c.id)).toEqual(["c2", "c1", "c3"]);
  expect(moveCue(sample, "c2", 1).cues.map((c) => c.id)).toEqual(["c1", "c3", "c2"]);
  expect(moveCue(sample, "c1", -1)).toBe(sample);
  expect(moveCue(sample, "c3", 1)).toBe(sample);
});

test("줄을 지우면 뒷길이 새 출발에서 이어지고, 가까운 줄이 골라진다", () => {
  const cut = removeCue(sample, "c1");
  expect(cut.cueId).toBe("c2");
  expect(shownPath(cut.show, "me", "c2")).toEqual(path([-11, 4], [-3.5, 6], [5, 4]));
  expect(positionAt(cut.show, "me", "c3")).toEqual({ x: 5, y: 4 }); // 도착은 그대로
  expect(removeCue(sample, "c3").cueId).toBe("c2");
  expect(removeCue({ ...sample, cues: [sample.cues[0]] }, "c1").cueId).toBeNull();
});

test("대도구를 겹치지 않게 놓고, 옮기고, 이름을 바꾸고, 지운다", () => {
  const one = addSetPiece(createShow(), " 나무 ", "p1");
  expect(one.setPieces).toEqual([{ id: "p1", name: "나무", x: 0, y: 5 }]);
  expect(addSetPiece(one, "의자", "p2").setPieces[1]).toMatchObject({ x: 3, y: 5 });
  expect(addSetPiece(one, " ", "p2")).toBe(one);
  expect(updateSetPiece(one, "p1", { x: 15, y: 8 }).setPieces[0]).toMatchObject({ x: 10, y: 8 }); // 윙으로는 못 나간다
  expect(updateSetPiece(one, "p1", { name: "큰 나무" }).setPieces[0]).toMatchObject({ name: "큰 나무", x: 0 });
  expect(updateSetPiece(one, "p1", { name: " " }).setPieces[0].name).toBe("나무");
  expect(removeSetPiece(one, "p1").setPieces).toEqual([]);
});
