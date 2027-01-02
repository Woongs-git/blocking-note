import { expect, test } from "vitest";
import { line, move, showWith, times } from "./fixtures.js";
import { guessOwner, mainName, ownerFor, ownersFor, insertScript, pageNumbers, parseScript, removeRows, scriptRows, rowsBetween, NO_ROWS, pickRows, insertAfter, copiedLines, pasteLines } from "../script/script.js";

const said = (text, known) => parseScript(text, known).map(({ names, text: words }) => `${names.join("+")}|${words}`);

test("이름과 대사를 나눈다", () => {
  expect(said("민수: 어디 가?\n지영 ： 집에.")).toEqual(["민수|어디 가?", "지영|집에."]);
  expect(said("민수(웃으며): 가자")).toEqual(["민수|(웃으며) 가자"]);
  expect(said("민수, 지영: 만세!")).toEqual(["민수+지영|만세!"]);
});

test("PDF에서 잘린 줄은 앞 대사에 이어 붙인다", () => {
  expect(said("민수: 오늘은 집에\n가지 말자.\n지영: 응.")).toEqual(["민수|오늘은 집에 가지 말자.", "지영|응."]);
});

test("괄호로 묶은 줄과 빈 줄 뒤의 글은 지문이다", () => {
  expect(said("민수: 안녕.\n(지영, 나간다)\n\n조명이 어두워진다.\n민수: 잘 가.")).toEqual([
    "민수|안녕.", "|(지영, 나간다)", "|조명이 어두워진다.", "민수|잘 가.",
  ]);
});

test("지문 바로 뒤에 이름 없이 이어지면 말하던 사람의 대사다", () => {
  expect(said("민수: 어디 가?\n(지영을 본다)\n대답해.")).toEqual(["민수|어디 가?", "|(지영을 본다)", "민수|대답해."]);
});

test("지문이 끼어들고 빈 줄 뒤에 이름 없이 이어지는 말은 앞사람의 대사다", () => {
  expect(said("민수: 조용히 해.\n\n사이.\n\n나는 종일 걸었는데\n발이 아파.\n지영: 응.")).toEqual(["민수|조용히 해.", "|사이.", "민수|나는 종일 걸었는데 발이 아파.", "지영|응."]);
  expect(said("민수: 안녕.\n\n지영, 모자를 쓴다.\n\n어디 가니?")).toEqual(["민수|안녕.", "|지영, 모자를 쓴다.", "민수|어디 가니?"]);
});

test("하는 일을 적은 글, 따옴표 속의 말, 장이 바뀐 뒤의 글은 앞사람의 대사로 보지 않는다", () => {
  expect(said("민수: 안녕.\n\n모두 웃는다.\n\n지영 등장.")).toEqual(["민수|안녕.", "|모두 웃는다.", "|지영 등장."]);
  expect(said('민수: 안녕.\n\n"가자!" 하고 뛰어나간다.')).toEqual(["민수|안녕.", '|"가자!" 하고 뛰어나간다.']);
  expect(said("민수: 안녕.\n\n- 막 -\n\n제 2 막\n\n여긴 어디일까?")).toEqual(["민수|안녕.", "|- 막 -", "|제 2 막", "|여긴 어디일까?"]);
  expect(said("민수\n안녕.\n민수\n그래.\n\n하인\n네, 갈게요.")).toEqual(["민수|안녕.", "민수|그래.", "|하인 네, 갈게요."]); // 한 번만 나온 이름일 수 있다
});

test("빈 줄 없이 이어진 여러 줄 지문은 하나로 묶는다", () => {
  expect(said("낡은 우체통이 놓인 골목.\n지영이 나무 계\n단에 기대어 있다.\n\n정오.\n민수: 응.")).toEqual(["|낡은 우체통이 놓인 골목. 지영이 나무 계 단에 기대어 있다.", "|정오.", "민수|응."]);
});

test("사이, 장 제목, 음향·조명은 다른 줄과 묶지 않는다", () => {
  expect(said("민수: 안녕.\n\n사이.\n지금 어디\n가니?")).toEqual(["민수|안녕.", "|사이.", "민수|지금 어디 가니?"]);
  expect(said("- 막 -\n제 2 막\n거실.\n저녁.")).toEqual(["|- 막 -", "|제 2 막", "|거실. 저녁."]);
  expect(said("지영이 앉는다.\n조명이 어두워진다.\n모두 나간다.\n지영: 응.")).toEqual(["|지영이 앉는다.", "|조명이 어두워진다.", "|모두 나간다.", "지영|응."]);
});

test("대사 바로 다음 줄에 붙은 지문을 떼어 낸다", () => {
  expect(said("민수: 갈게.\n아래층에서 노크 소리가 들린다.\n지영: 응.")).toEqual(["민수|갈게.", "|아래층에서 노크 소리가 들린다.", "지영|응."]);
  expect(said("민수: 갈게.\n지영, 창밖을 보며\n웃는다.\n같이 갈래?\n지영: 응.")).toEqual(["민수|갈게.", "|지영, 창밖을 보며 웃는다.", "민수|같이 갈래?", "지영|응."]);
  expect(said("민수: 갈게.\n사이\n정말이야.")).toEqual(["민수|갈게.", "|사이", "민수|정말이야."]);
  expect(said("민수: 갔대.\n지영이 어제 떠났다.\n나는 매일 운다.\n지영: 응.")).toEqual(["민수|갔대. 지영이 어제 떠났다. 나는 매일 운다.", "지영|응."]); // 대사일 수 있으면 떼지 않는다
});

test("쌍점 없이 칸을 띄웠거나, 이름만 따로 적은 대본도 나눈다", () => {
  expect(said("민수\t어디 가?\n지영\t집에.\n민수\t같이 가.\n지영\t그래.")).toEqual(["민수|어디 가?", "지영|집에.", "민수|같이 가.", "지영|그래."]);
  expect(said("민수\n어디 가?\n지영\n집에.\n민수\n그래.\n지영\n안녕.")).toEqual(["민수|어디 가?", "지영|집에.", "민수|그래.", "지영|안녕."]);
  expect(said("민수 어디 가?\n지영 집에.", ["민수", "지영"])).toEqual(["민수|어디 가?", "지영|집에."]);
});

test("쪽 번호는 빼고, 시각은 이름으로 보지 않는다", () => {
  expect(said("민수: 안녕\n- 12 -\n지영: 응\n\n10:30 밤")).toEqual(["민수|안녕", "지영|응", "|10:30 밤"]);
  expect(said(" \n\n")).toEqual([]);
});

test("같은 이름이나 성을 뺀 이름의 배역을 찾는다", () => {
  const show = { people: [{ id: "a", name: "김민석" }, { id: "b", name: "정완" }], groups: [{ id: "g", name: "앙상블" }] };
  expect(guessOwner(show, "정완")).toBe("b");
  expect(guessOwner(show, "민석")).toBe("a");
  expect(guessOwner(show, "앙상블")).toBe("g");
  expect(guessOwner(show, "주영")).toBe("new");
});

test("대본을 넣으면 장의 맨 뒤에 차례로 이어진다", () => {
  const show = showWith([move("m", "a", 0, 2)], { groups: [{ id: "g", name: "앙상블", color: "#475063", memberIds: ["a", "b"] }] });
  const rows = [
    { names: ["가"], text: "네" },
    { names: ["주영"], text: "네" },
    { names: [], text: "(암전)" },
    { names: ["모두"], text: "네" },
    { names: ["밤"], text: "열 시" },
  ];
  let n = 0;
  const result = insertScript(show, 0, rows, { 가: "a", 주영: "new", 모두: "g", 밤: "note" }, () => `id${++n}`);
  const added = result.people.at(-1);
  expect(added.name).toBe("주영");
  const items = result.acts[0].items.slice(1);
  expect(items.map((i) => i.groupId ?? i.personId)).toEqual(["a", added.id, null, "g", null]);
  expect(items[3].memberIds).toEqual(["a", "b"]);
  expect(items[4].text).toBe("밤: 열 시");
  expect(items[0].t).toBe(2);
  for (let i = 1; i < items.length; i++) expect(items[i].t).toBeCloseTo(items[i - 1].t + items[i - 1].d);
});

test("함께 하는 대사는 동시에 들어가고, 대본에는 한 줄로 보인다", () => {
  const result = insertScript(showWith([]), 0, [{ names: ["가", "나"], text: "만세" }], { 가: "a", 나: "b" }, () => crypto.randomUUID());
  expect(Object.values(times(result.acts[0].items))).toEqual([0, 0]);
  expect(scriptRows(result.acts[0].items)).toHaveLength(1);
});

test("이동은 그때 하던 대사 줄에 붙는다", () => {
  const items = [line("l2", "b", 3, 1), move("m1", "a", 0, 1), line("l1", "a", 1, 2), move("m2", "b", 1, 1), move("m3", "a", 3, 1)];
  const rows = scriptRows(items).map((row) => [row.lines.map((i) => i.id).join(), row.moves.map((i) => i.id).join()]);
  expect(rows).toEqual([["", "m1"], ["l1", "m2"], ["l2", "m3"]]);
});

test("맥에서 자모가 나뉘어 복사된 이름도 알아본다", () => {
  expect(said("민수: 안녕".normalize("NFD"))).toEqual(["민수|안녕"]);
});

test("이어진 대사가 배역 이름으로 시작해도 새 대사로 보지 않는다", () => {
  expect(said("지영: 있잖아,\n민수 어디 갔어?\n민수: 여기.", ["민수", "지영"])).toEqual(["지영|있잖아, 민수 어디 갔어?", "민수|여기."]);
});

test("숫자로 끝나는 이름도 알아본다", () => {
  expect(said("남자1: 뭐야\n앙상블 2: 네")).toEqual(["남자1|뭐야", "앙상블 2|네"]);
});

test("줄 첫머리에 같은 말이 되풀이되어도 쌍점 대본으로 읽는다", () => {
  expect(said("민수: 하나\n내가 간다\n민수: 둘\n내가 온다\n민수: 셋\n내가 본다")).toEqual([
    "민수|하나 내가 간다", "민수|둘 내가 온다", "민수|셋 내가 본다",
  ]);
});

test("끝난 대사 뒤에서 두 줄에 걸친 괄호는 지문이다", () => {
  expect(said("민수: 저기.\n(지영, 안쪽에서\n걸어 나온다)\n지영: 응.")).toEqual(["민수|저기.", "|(지영, 안쪽에서 걸어 나온다)", "지영|응."]);
  expect(said("민수: 저기 봐\n(웃으며 손을\n흔든다) 안녕!")).toEqual(["민수|저기 봐 (웃으며 손을 흔든다) 안녕!"]);
});

test("대본의 줄을 지우면 뒤가 당겨지고, 이동은 함께 지우거나 남긴다", () => {
  const items = [line("l1", "a", 0, 1), line("l2", "b", 1, 1), move("m2", "b", 1, 1), line("l3", "a", 2, 1), line("l4", "b", 3, 1)];
  const middle = scriptRows(items).slice(1, 3);
  expect(times(removeRows(items, middle, true))).toEqual({ l1: 0, l4: 1 });
  expect(times(removeRows(items, middle, false))).toEqual({ l1: 0, m2: 1, l4: 2 });
  expect(removeRows(items, scriptRows(items), true)).toEqual([]);
  const [first, , third] = scriptRows(items);
  expect(times(removeRows(items, [first, third], true))).toEqual({ l2: 0, m2: 0, l4: 1 }); // 떨어진 줄을 지우면 사이의 줄은 남는다
});

test("지문은 글이 길어도 짧게 지나간다", () => {
  const rows = [{ names: [], text: "(민수, 무대 안쪽에서 아주 천천히 걸어 나와 의자에 앉는다)" }, { names: ["가"], text: "응" }];
  const items = insertScript(showWith([]), 0, rows, { 가: "a" }, () => crypto.randomUUID()).acts[0].items;
  expect(items.map((i) => [i.t, i.d])).toEqual([[0, 1], [1, 1.3]]);
});

test("띄어쓰기만 다른 이름은 같은 사람이다", () => {
  expect(said("민 수: 가자\n지영: 응\n민수: 어서")).toEqual(["민 수|가자", "지영|응", "민 수|어서"]);
  expect(said("민 수: 가자", ["민수"])).toEqual(["민수|가자"]); // 아는 배역이면 그 이름으로 적는다
});

test("지문과 지문 사이에 말이 있으면 대사다", () => {
  expect(said("민수: 안녕.\n(웃으며) 잘 지냈어 (운다)")).toEqual(["민수|안녕. (웃으며) 잘 지냈어 (운다)"]);
  expect(said("민수: 안녕.\n(문(門) 쪽으로 간다)")).toEqual(["민수|안녕.", "|(문(門) 쪽으로 간다)"]);
});

test("쪽 번호로 보고 뺀 줄을 알려 준다", () => {
  expect(pageNumbers("민수: 몇 개?\n3\n지영: 응\n- 12 -")).toEqual(["3", "- 12 -"]);
});

test("등장인물, 장소 같은 머리말은 배역으로 넣지 않는다", () => {
  const show = showWith([]);
  expect(["등장인물", "장소", "때", "나오는 사람들"].map((name) => guessOwner(show, name))).toEqual(["note", "note", "note", "note"]);
  expect(guessOwner({ ...show, people: [{ id: "x", name: "때" }] }, "때")).toBe("x"); // 그런 이름의 배역이 이미 있으면 그 사람
  expect(guessOwner(show, "경찰")).toBe("new"); // 한 번만 말하는 배역도 있다
});

test("지문만 이어진 줄은 지문이다", () => {
  expect(said("민수: 안녕.\n(잠시 사이) (조명이 바뀐다)")).toEqual(["민수|안녕.", "|(잠시 사이) (조명이 바뀐다)"]);
});

test("전에 골라 둔 배역이나 그룹이 지워졌으면 다시 짐작한다", () => {
  const show = showWith([]);
  expect(ownerFor(show, "지영", "a")).toBe("a"); // 직접 고른 것
  expect(ownerFor(show, "지영", "note")).toBe("note");
  expect(ownerFor(show, "지영", undefined)).toBe("b"); // 고르지 않았으면 짐작
  expect(ownerFor(show, "경찰", "지운 배역")).toBe("new");
});

test("두 줄 사이의 줄을 모두 고른다. 아래에서 위로 골라도 같고, 없어진 줄이면 아무것도 없다", () => {
  const rows = ["r1", "r2", "r3", "r4"].map((id) => ({ id }));
  expect(rowsBetween(rows, "r2", "r4").map((r) => r.id)).toEqual(["r2", "r3", "r4"]);
  expect(rowsBetween(rows, "r4", "r2").map((r) => r.id)).toEqual(["r2", "r3", "r4"]);
  expect(rowsBetween(rows, "r2", "없음")).toEqual([]);
});

test("이름을 [대괄호]로 적은 대본은 대괄호를 떼고 나눈다. 한 번만 나온 이름도 나눈다", () => {
  expect(said("[올가]\t흥얼거리지 마.\n[이리나] (달려가며)선생님!\n[올가] 정말\n지겨워요.\n[솔료니이] 잘 알죠.")).toEqual([
    "올가|흥얼거리지 마.", "이리나|(달려가며) 선생님!", "올가|정말 지겨워요.", "솔료니이|잘 알죠.",
  ]);
  expect(said("장소: 거실\n\n[올가]: 어디 가니?\n[마샤]: 집에.").slice(-2)).toEqual(["올가|어디 가니?", "마샤|집에."]);
});

test("[대괄호] 이름만 따로 있는 줄이면 다음 줄이 대사다", () => {
  expect(said("[올가]\n어디 가니?\n[마샤]\n집에.\n[올가]\n그래.\n[마샤]\n안녕.")).toEqual(["올가|어디 가니?", "마샤|집에.", "올가|그래.", "마샤|안녕."]);
});

test("대사 사이에 혼자 있는 [암전]은 지문이다", () => {
  expect(said("[올가] 어디 가니?\n[암전]\n[마샤] 집에.\n[암전]")).toEqual(["올가|어디 가니?", "|[암전]", "마샤|집에.", "|[암전]"]);
});

test("삭제할 줄은 누른 줄 하나만 고르고, Shift를 누르면 처음 고른 줄부터 거기까지 고른다", () => {
  const rows = ["a", "b", "c", "d"].map((id) => ({ id }));
  const one = pickRows(rows, NO_ROWS, "a", {});
  expect(one.ids).toEqual(["a"]);
  expect(pickRows(rows, one, "b", {}).ids).toEqual(["b"]); // 아래 줄을 눌러도 두 개가 되지 않는다
  const three = pickRows(rows, one, "c", { shift: true });
  expect(three.ids).toEqual(["a", "b", "c"]);
  expect(pickRows(rows, three, "b", { shift: true }).ids).toEqual(["a", "b"]); // 늘렸다가 다시 줄일 수 있다
  expect(pickRows(rows, NO_ROWS, "b", { shift: true }).ids).toEqual(["b"]); // 고른 것이 없으면 그 줄만
});

test("⌘를 누르면 떨어진 줄을 더하고, 고른 줄을 다시 누르면 뺀다", () => {
  const rows = ["a", "b", "c", "d"].map((id) => ({ id }));
  const two = pickRows(rows, pickRows(rows, NO_ROWS, "a", {}), "c", { toggle: true });
  expect(two.ids).toEqual(["a", "c"]);
  expect(pickRows(rows, two, "a", { toggle: true }).ids).toEqual(["c"]);
  expect(pickRows(rows, two, "d", { shift: true }).ids).toEqual(["c", "d"]); // Shift는 마지막에 누른 줄부터
});

test("긴 이름은 아는 배역이거나 두 번 넘게 나오면 이름으로 본다", () => {
  const long = "올가 세르게예브나 프로조로바";
  const script = `올가: 안녕.\n${long}: 대사야.\n올가: 그래.`;
  const rows = [{ names: ["올가"], text: "안녕." }, { names: [long], text: "대사야." }, { names: ["올가"], text: "그래." }];
  expect(parseScript(script, [long])).toEqual(rows);
  expect(parseScript(`${script}\n${long}: 또.`)).toEqual([...rows, { names: [long], text: "또." }]);
  expect(parseScript("Mr. Kim: 네.\n민수: 응.", ["Mr. Kim"])[0]).toEqual({ names: ["Mr. Kim"], text: "네." });
  // 한 번만 나온 긴 글은 이름이 아니다
  expect(parseScript("민수: 안녕.\n\n무대 한가운데에 놓인 낡은 나무 의자 위: 편지가 있다.")[1].names).toEqual([]);
});

test("쌍점 뒤가 비어 있어도 다음 사람의 대사를 가져오지 않는다", () => {
  expect(parseScript("민수:\n지영: 안녕.\n민수: 응.")).toEqual([{ names: ["지영"], text: "안녕." }, { names: ["민수"], text: "응." }]);
  expect(parseScript("민수:\n어디 가?\n지영: 집.")[0]).toEqual({ names: ["민수"], text: "어디 가?" });
});

test("낱말 사이가 모두 두 칸인 PDF에서, 이름으로 시작하는 지문을 대사로 읽지 않는다", () => {
  const source = "민수\t오늘  정말  춥다.\n지영\t그러게  말이야.\n\n민수,  천천히  창가로  간다.\n\n지영\t같이  가자.\n\n모두  창밖을  바라본다.\n\n민수\t눈이  온다,  눈!\n\n모두  말없이  서  있다.";
  expect(said(source, ["민수", "지영"])).toEqual([
    "민수|오늘 정말 춥다.", "지영|그러게 말이야.", "|민수, 천천히 창가로 간다.", "지영|같이 가자.",
    "|모두 창밖을 바라본다.", "민수|눈이 온다, 눈!", "|모두 말없이 서 있다.",
  ]);
});

test("이름 뒤에만 두 칸을 둔 대본은 그 두 칸으로 이름을 찾는다", () => {
  expect(said("민수  오늘 정말 춥다.  그렇지?\n지영  그러게 말이야.\n민수  같이 가자.\n지영  응.")).toEqual([
    "민수|오늘 정말 춥다.  그렇지?", "지영|그러게 말이야.", "민수|같이 가자.", "지영|응.",
  ]);
});

test("고른 종류가 있으면 짐작하지 않고 그대로 넣는다", () => {
  const rows = [{ names: [], text: "멀리서 기차가 지나간다", kind: "cue" }, { names: [], text: "암전", kind: "direction" }, { names: [], text: "암전" }];
  const items = insertScript(showWith([]), 0, rows, {}, () => crypto.randomUUID()).acts[0].items;
  expect(items.map((i) => i.kind)).toEqual(["cue", "direction", "cue"]);
});

test("노래 번호로 시작하는 줄은 제목이라서, 앞뒤의 대사와 묶지 않는다", () => {
  expect(said("민수: 이제 가야 해.\nM01 새벽의 노래 / 모두\n지영: 잘 가.")).toEqual(["민수|이제 가야 해.", "|M01 새벽의 노래 / 모두", "지영|잘 가."]);
  expect(said("민수: 이제 가야\n#M2. 새벽의 노래\n지영: 잘 가.")).toEqual(["민수|이제 가야", "|#M2. 새벽의 노래", "지영|잘 가."]);
  expect(said("민수: 응.\n\n문이 열린다\nM-3 재회")).toEqual(["민수|응.", "|문이 열린다", "|M-3 재회"]);
  expect(said("민수: 응.\nMC가 온다고?")).toEqual(["민수|응. MC가 온다고?"]);
});

test("성만 뺀 이름은 같은 사람으로 묶는다", () => {
  const nobody = { groups: [], people: [] };
  expect(ownersFor(nobody, { 도윤: 14, 최도윤: 121 }, {})).toEqual({ 도윤: "as:최도윤", 최도윤: "new" });
  expect(ownersFor(nobody, { 도윤: 3, 최도윤: 5, 박도윤: 5 }, {}).도윤).toBe("new"); // 누구인지 알 수 없다
  expect(ownersFor(nobody, { 할머니: 3, 외할머니: 5, 학생: 2, 남학생: 2 }, {})).toEqual({ 할머니: "new", 외할머니: "new", 학생: "new", 남학생: "new" }); // 성이 아니다
});

test("긴 이름에서 홀소리 하나만 다르면 잘못 적은 것으로 보고, 많이 나온 이름으로 묶는다", () => {
  const nobody = { groups: [], people: [] };
  expect(ownersFor(nobody, { 에스메랄다: 30, 애스메랄다: 2 }, {})).toEqual({ 에스메랄다: "new", 애스메랄다: "as:에스메랄다" });
  expect(ownersFor(nobody, { 간호사가: 5, 간호사나: 2, 민서: 5, 민수: 2 }, {})).toEqual({ 간호사가: "new", 간호사나: "new", 민서: "new", 민수: "new" });
});

test("같은 사람인지 직접 고른 것이 짐작보다 먼저다", () => {
  const nobody = { groups: [], people: [] };
  const times = { 도윤: 14, 최도윤: 121, 두목: 3 };
  expect(ownersFor(nobody, times, { 도윤: "new" }).도윤).toBe("new"); // 따로 둔다
  expect(ownersFor(nobody, times, { 두목: "as:도윤" })).toEqual({ 도윤: "as:최도윤", 최도윤: "new", 두목: "as:도윤" });
  expect(ownersFor(nobody, times, { 최도윤: "as:도윤" })).toMatchObject({ 도윤: "new", 최도윤: "as:도윤" }); // 서로를 가리키지 않는다
  expect(ownersFor(nobody, times, { 두목: "as:없는 이름" }).두목).toBe("new");
  expect(mainName("두목", { 두목: "as:도윤", 도윤: "as:최도윤", 최도윤: "new" })).toBe("최도윤");
});

test("직접 추가한 이름은 대본의 다른 이름과 다르게 적혀 있어도 찾는다", () => {
  const read = (text, added) => parseScript(text, added, added).map(({ names, text: words }) => `${names.join("+")}|${words}`);
  const script = (odd) => `민수: 누구세요?\n지영: 저예요.\n${odd}\n민수: 네.`;
  expect(read(script("경비 문 닫아요."), [])[1]).toBe("지영|저예요. 경비 문 닫아요."); // 추가하기 전에는 앞사람의 말에 붙는다
  for (const odd of ["경비 문 닫아요.", "경비  문 닫아요.", "[경비] 문 닫아요.", "경비\n문 닫아요.", "경 비 문 닫아요."]) {
    expect(read(script(odd), ["경비"])).toEqual(["민수|누구세요?", "지영|저예요.", "경비|문 닫아요.", "민수|네."]);
  }
});

test("직접 추가한 이름으로 시작해도 지문이나 다른 낱말이면 대사로 보지 않는다", () => {
  const names = (text) => parseScript(text, ["경비"], ["경비"]).map((row) => row.names.join());
  expect(names("민수: 누구세요?\n\n경비 문 쪽으로 걸어간다.")).toEqual(["민수", ""]);
  expect(names("민수: 누구세요?\n\n경비원 셋이 들어온다.")).toEqual(["민수", ""]);
});

test("직접 추가한 새 배역은 대사가 없어도 만든다", () => {
  const show = insertScript(showWith([]), 0, [{ names: ["민수"], text: "응." }], { 민수: "a", 경비: "new" }, () => "id");
  expect(show.people.map((p) => p.name)).toEqual(["민수", "지영", "경비"]);
});

test("직접 추가한 이름은 앞뒤에 기호가 있어도 찾는다", () => {
  const read = (odd) => parseScript(`민수: 누구세요?\n지영: 저예요.\n${odd}\n민수: 네.`, ["경비"], ["경비"]).map(({ names, text }) => `${names.join("+")}|${text}`)[2];
  for (const tag of ["(경비)", "<경비>", "【경비】", "• 경비", "12. 경비:", "경비;", "경비 -", "경비,", "경비.", "경비|"]) expect(read(`${tag} 문 닫아요.`)).toBe("경비|문 닫아요.");
  for (const tag of ["(경비)", "-경비-", "<경비>"]) expect(read(`${tag}\n문 닫아요.`)).toBe("경비|문 닫아요.");
  for (const tag of ["경비, 민수:", "(경비 / 민수)", "경비/민수"]) expect(read(`${tag} 문 닫아요.`)).toBe("경비+민수|문 닫아요.");
  expect(read("경비 이제 나는 간다.")).toBe("경비|이제 나는 간다."); // "나는"이 있으면 말이다
});

test("직접 추가한 이름이 괄호에 혼자 적혀 있으면, 다른 사람의 (이름)도 말하는 사람이다", () => {
  const song = "민수: 가자.\n지영: 그래.\n\n(경비)\n새벽이 오면\n(민수 / 지영)\n우리는 떠나네\n(민수, 웃는다)";
  const read = (added) => parseScript(song, added, added).slice(2).map(({ names, text }) => `${names.join("+")}|${text}`);
  expect(read(["경비"])).toEqual(["경비|새벽이 오면", "민수+지영|우리는 떠나네", "|(민수, 웃는다)"]);
});

test("직접 추가한 이름을 부르거나 이야기하는 줄은 그 사람의 대사가 아니다", () => {
  const names = (line) => parseScript(`민수: 누구세요?\n\n${line}`, ["경비"], ["경비"]).at(-1).names.join();
  for (const line of ["경비!", "경비?", "(경비, 창가에 기대선다)", "(경비 등장)", "경비, 문을 열고 들어온다."]) expect(names(line)).not.toBe("경비");
});

test("노래에서 (이름) 줄이 되풀이되면 그 아래를 부르는 사람으로 본다. 여럿이면 함께 부른다", () => {
  const talk = "민수: 가자.\n지영: 그래.\n태오: 나도.\n\n";
  const read = (song) => parseScript(talk + song).slice(3).map(({ names, text }) => `${names.join("+")}|${text}`);
  expect(read("(민수)\n새벽이 오면\n(지영 태오)\n우리는 떠나네\n멀리멀리\n(민수, 지영, 태오)\n다 같이")).toEqual(["민수|새벽이 오면", "지영+태오|우리는 떠나네 멀리멀리", "민수+지영+태오|다 같이"]);
  expect(read("(민수)\n새벽이 오면\n\n(사이)\n(지영에게)\n가자")[0]).toBe("|(민수)"); // 한 번뿐이면 지문일 수 있다
  expect(read("(민수)\n가\n(지영)\n나\n(태오)\n다\n(민수 웃는다)\n(암전)").slice(3)).toEqual(["|(민수 웃는다)", "|(암전)"]);
});

// ── 줄 사이에 넣기 ──
const song = (id, t, d) => ({ id, type: "song", name: id, t, d });
const talk = () => [line("l1", "a", 0, 2), line("l2", "b", 2, 2), line("l3", "a", 4, 2)];
const order = (items) => scriptRows(items).map((r) => r.id);

test("줄 사이에 넣으면 누구의 말이든 뒤가 모두 밀린다", () => {
  const items = insertAfter(talk(), "l1", [line("new", "c", 0, 3)]);
  expect(times(items)).toEqual({ l1: 0, new: 2, l2: 5, l3: 7 });
  expect(order(items)).toEqual(["l1", "new", "l2", "l3"]);
});

test("맨 앞(null)과 맨 뒤에도 넣는다", () => {
  expect(times(insertAfter(talk(), null, [line("new", "b", 0, 1)]))).toEqual({ new: 0, l1: 1, l2: 3, l3: 5 });
  expect(times(insertAfter(talk(), "l3", [line("new", "a", 0, 1)]))).toEqual({ l1: 0, l2: 2, l3: 4, new: 6 });
});

test("빈 시간이 있으면 모자란 만큼만 민다. 대사 뒤에 이어진 이동은 앞줄에 남는다", () => {
  const gap = [line("l1", "a", 0, 2), line("l2", "b", 6, 2)];
  expect(times(insertAfter(gap, "l1", [line("new", "a", 0, 3)]))).toEqual({ l1: 0, new: 2, l2: 6 });
  const walked = insertAfter([line("l1", "a", 0, 2), move("m", "a", 2, 2), line("l2", "b", 4, 2)], "l1", [line("new", "b", 0, 1)]);
  expect(times(walked)).toEqual({ l1: 0, m: 2, new: 4, l2: 5 });
  expect(scriptRows(walked)[0].moves.map((m) => m.id)).toEqual(["m"]);
});

test("동시에 시작하는 줄들은 떼어 놓지 않고, 그 뒤에 넣는다", () => {
  const items = [line("cue", null, 0, 5), line("l1", "a", 0, 2), line("l2", "b", 2, 2)];
  expect(times(insertAfter(items, "cue", [line("new", "a", 0, 1)]))).toEqual({ cue: 0, l1: 0, new: 2, l2: 3 });
});

test("다음에 노래가 시작하면 노래와 그 안의 것을 함께 밀고, 노래 안이면 박자를 지킨다", () => {
  const before = [line("l1", "a", 0, 2), song("s", 2, 10), move("m", "b", 5, 1)];
  expect(times(insertAfter(before, "l1", [line("new", "b", 0, 3)]))).toEqual({ l1: 0, new: 2, s: 5, m: 8 });
  const inside = insertAfter([song("s", 0, 20), ...talk()], "l1", [line("new", "c", 0, 3)]);
  expect(times(inside)).toEqual({ s: 0, l1: 0, new: 2, l2: 2, l3: 4 });
  expect(order(inside)).toEqual(["l1", "new", "l2", "l3"]);
});

// ── 복사해서 붙여 넣기 ──
const ids = () => { let n = 0; return () => `n${++n}`; };

test("대사만 차례대로 복사한다", () => {
  expect(copiedLines([line("l2", "b", 2, 2), move("m", "a", 0, 1), line("l1", "a", 0, 2)]).map((l) => l.id)).toEqual(["l1", "l2"]);
});

test("고른 줄 바로 뒤에 새 막대로 붙이고, 여러 줄이면 이어서 붙인다", () => {
  const show = showWith(talk());
  const one = pasteLines(show, 0, [talk()[0]], { after: "l2" }, ids());
  expect(times(one.items)).toEqual({ l1: 0, l2: 2, n1: 4, l3: 6 });
  expect(one.items.find((i) => i.id === "n1")).toMatchObject({ personId: "a", text: "l1", d: 2 });
  expect(one.ids).toEqual(["n1"]);
  const two = pasteLines(show, 0, talk().slice(0, 2), { after: "l3" }, ids());
  expect(times(two.items)).toEqual({ l1: 0, l2: 2, l3: 4, n1: 6, n2: 8 });
});

test("고른 줄이 없으면 그때에 붙이고, 함께 하는 말은 함께 붙인다", () => {
  const both = [line("x", "a", 0, 2, "만세"), line("y", "b", 0, 2, "만세")];
  expect(times(pasteLines(showWith(both), 0, both, { at: 2 }, ids()).items)).toEqual({ x: 0, y: 0, n1: 2, n2: 2 });
});

test("지운 배역의 대사는 붙이지 않는다", () => {
  const show = showWith(talk());
  expect(pasteLines(show, 0, [line("old", "gone", 0, 2)], { at: 0 }, ids())).toBe(null);
  expect(pasteLines(show, 0, [{ ...line("old", null, 0, 2), groupId: "gone", memberIds: ["a"] }], { at: 0 }, ids())).toBe(null);
});
