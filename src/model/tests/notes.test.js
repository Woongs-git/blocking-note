import { expect, test } from "vitest";
import { anchored, flowing, insertItems } from "../flow/flow.js";
import { line, showWith, times } from "./fixtures.js";
import { fillKinds, moveNote, noteKind, placesFor } from "../flow/notes.js";
import { insertScript } from "../script/script.js";

const cue = (id, t, d, text = id) => ({ ...line(id, null, t, d, text), kind: "cue" });
const direction = (id, t, d, text = id) => ({ ...line(id, null, t, d, text), kind: "direction" });

test("소리나 빛이 하는 일은 음향·조명이다", () => {
  const cues = [
    "음악 흐르는 가운데 무대 서서히 밝아진다.", "암전", "(조명이 바뀐다)", "멀리서 종소리가 들린다", "천둥소리",
    "전화벨이 울린다", "무대 어두워진다", "서서히 밝아진다", "M1. 서곡", "막이 오른다",
  ];
  expect(cues.filter((text) => noteKind(text) !== "cue")).toEqual([]);
});

test("사람이 하는 일은 지문이다", () => {
  const directions = [
    "자화상을 그리려 하지만 뜻대로 되지 않는 듯하다.", "(웃으며)", "문 쪽으로 간다", "소리를 지른다", "소리 없이 운다",
    "표정이 어두워진다", "낮은 목소리로", "무대 뒤로 사라진다", "장소: 학교 앞",
  ];
  expect(directions.filter((text) => noteKind(text) !== "direction")).toEqual([]);
});

test("음악이 나와도 배역 이름이 있으면 지문이다", () => {
  expect(noteKind("음악 속에 민수가 걸어 나온다", ["민수"])).toBe("direction");
  expect(noteKind("음악 속에 민수가 걸어 나온다", ["지영"])).toBe("cue");
});

test("대본을 넣으면 지문과 음향·조명으로 나뉜다", () => {
  const rows = [{ names: [], text: "음악이 흐른다" }, { names: [], text: "의자에 앉는다" }, { names: ["지영"], text: "안녕" }];
  const show = insertScript(showWith([]), 0, rows, { 지영: "b" }, () => crypto.randomUUID());
  expect(show.acts[0].items.map((i) => i.kind)).toEqual(["cue", "direction", undefined]);
});

test("전에 적은 기록도 열 때 나눈다. 직접 옮긴 것은 그대로 둔다", () => {
  const show = fillKinds(showWith([line("n", null, 0, 1, "의자에 앉는다"), line("c", null, 1, 1, "암전"), direction("own", 2, 1, "암전"), line("l", "a", 3, 1)]));
  expect(show.acts[0].items.map((i) => i.kind)).toEqual(["direction", "cue", "direction", undefined]);
});

test("지문과 음향·조명은 같은 때에 있을 수 있다", () => {
  expect(times(insertItems([cue("c", 0, 2)], [direction("n", 0, 1)], 0).items)).toEqual({ c: 0, n: 0 });
  expect(times(insertItems([cue("c", 0, 2)], [cue("c2", 0, 1)], 0).items)).toEqual({ c2: 0, c: 1 });
});

test("다른 줄로 옮기면 때는 그대로고, 거기 있던 막대와 겹치면 뒤로 민다", () => {
  expect(moveNote([direction("n", 1, 1)], "n", { personId: null, kind: "cue" }).items).toEqual([cue("n", 1, 1)]);
  expect(times(moveNote([cue("c", 0, 2), direction("n", 0, 1)], "n", { personId: null, kind: "cue" }).items)).toEqual({ n: 0, c: 1 });
});

test("대사로 옮기면 말하는 사람이 붙고, 말할 만큼 길어지면서 뒤가 밀린다", () => {
  const items = [cue("c", 1, 0.5, "어디 가니"), line("next", "b", 1.5, 2)]; // "어디 가니"는 1.5만큼 말한다
  const { items: moved, now } = moveNote(items, "c", { personId: "a" });
  expect(moved.find((i) => i.id === "c")).toEqual(line("c", "a", 1, 1.5, "어디 가니"));
  expect(times(moved)).toEqual({ c: 1, next: 2.5 });
  expect(now).toBe(1);
});

test("그룹의 대사로도 옮긴다", () => {
  const { items } = moveNote([direction("n", 0, 3, "와")], "n", { groupId: "g", memberIds: ["a", "b"] });
  expect(items).toEqual([{ id: "n", type: "line", groupId: "g", memberIds: ["a", "b"], t: 0, d: 3, text: "와" }]);
});

test("노래가 나오는 동안 대사로 옮기면, 같은 사람의 막대만 밀린다", () => {
  const items = [cue("c", 1, 0.5, "어디 가니"), line("mine", "a", 1.5, 1), line("other", "b", 1.5, 1), cue("light", 1.5, 1)];
  expect(times(moveNote(items, "c", { personId: "a" }, anchored).items)).toEqual({ c: 1, mine: 2.5, other: 1.5, light: 1.5 });
});

test("대사로 옮긴 것도 지문이나 다른 사람의 대사로 이어서 옮긴다. 옮길 수 있는 곳에 지금 있는 줄은 없다", () => {
  const show = showWith([], { groups: [{ id: "g", name: "앙상블", memberIds: ["a", "b"] }] });
  const go = (item, name) => moveNote([item], "c", placesFor(show, item).find((p) => p.name === name).owner).items[0];
  const spoken = go(cue("c", 1, 2, "안녕"), "민수의 대사");
  expect(placesFor(show, spoken).map((p) => p.name)).toEqual(["지문", "음향·조명", "지영의 대사", "앙상블의 대사"]);
  expect(go(spoken, "지문")).toEqual(direction("c", 1, 2, "안녕"));
  expect(go(spoken, "지영의 대사")).toEqual(line("c", "b", 1, 2, "안녕"));
  const together = go(spoken, "앙상블의 대사");
  expect(placesFor(show, together).map((p) => p.name)).toEqual(["지문", "음향·조명", "민수의 대사", "지영의 대사"]);
  expect(go(together, "민수의 대사")).toEqual(spoken);
});

test("다른 줄로 끌면서 때도 함께 옮긴다", () => {
  const items = [cue("c", 0, 2, "안녕"), line("mine", "a", 3, 2)];
  expect(times(moveNote(items, "c", { personId: "a" }, flowing, 3.5).items)).toEqual({ mine: 3, c: 5 }); // 말하는 중이면 그 대사가 끝난 뒤
  expect(times(moveNote(items, "c", { personId: "b" }, flowing, 3.5).items)).toEqual({ mine: 3, c: 3.5 });
});
