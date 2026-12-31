import { expect, test } from "vitest";
import { adviceFor, linesFor, piecesOf, signed, speakerAt, vote } from "../script/review.js";

const source = "민수: 우산 있어?\n\n그럼 뛰자\n멀리  간다.\n\n12\n지영: 응.";

test("모델에게 줄 줄을 고른다. 빈 줄과 쪽 번호는 빼고, 앞에 빈 줄이 있었는지 남긴다", () => {
  expect(linesFor(source).map(({ text, name, row, gap }) => [text, name, row, gap])).toEqual([
    ["우산 있어?", "민수", 0, true], ["그럼 뛰자", null, 1, true], ["멀리 간다.", null, 1, false], ["응.", "지영", 2, true],
  ]);
});

test("이름만 있는 줄도 모델에게 준다", () => {
  expect(signed([{ text: "", name: "민수" }, { text: "안녕", name: null }, { text: "", name: null }])).toEqual([
    { text: "", name: "민수", gap: true }, { text: "안녕", name: null, gap: false },
  ]);
});

test("여러 모델의 확률을 평균 낸다", () => {
  expect(vote([[[1, 0, 0]], [[0.5, 0.25, 0.25]]])).toEqual([[0.75, 0.125, 0.125]]);
});

const lyrics = "민수: 가자.\n\n비 오는 거리\n너의 이름이\n그 여름날\n\n지영: 응.";
const rows = [{ names: ["민수"], text: "가자." }, { names: [], text: "비 오는 거리 너의 이름이 그 여름날" }, { names: ["지영"], text: "응." }];
const speech = [0.95, 0.03, 0.02];
const maybe = [0.6, 0.3, 0.1];
const note = [0.04, 0.95, 0.01];
const cue = [0.03, 0.05, 0.92];

test("규칙과 답이 다르고 확신이 0.9 이상인 줄이 있어야 권한다", () => {
  const lines = linesFor(lyrics);
  const piece = piecesOf(rows, lines, {})[1];
  expect(piece.at).toEqual([1, 2, 3]);
  const kindsOf = (all, kind = "direction") => adviceFor(piece, lines, all, kind).map((a) => [a.kind, a.at]);
  expect(kindsOf([speech, maybe, maybe, maybe, speech])).toEqual([]);
  expect(kindsOf([speech, note, note, note, speech])).toEqual([]);
  expect(kindsOf([speech, speech, speech, speech, speech], "speech")).toEqual([]);
  expect(kindsOf([speech, note, cue, note, speech])).toEqual([["cue", [2]]]);
  expect(kindsOf([speech, maybe, speech, maybe, speech])).toEqual([["speech", [1, 2, 3]]]); // 한 덩어리에서 AI의 답이 같은 줄은 함께 권한다
});

test("이름이 적힌 줄은 권하지 않는다", () => {
  const lines = linesFor(lyrics);
  expect(adviceFor(piecesOf(rows, lines, {})[0], lines, Array(5).fill(note), "speech")).toEqual([]);
});

test("바꾼 줄은 덩어리에서 떼어 내고, 나머지는 그대로 둔다", () => {
  const lines = linesFor(lyrics);
  const change = { [lines[2].key]: { kind: "speech", names: ["민수"] }, [lines[3].key]: { kind: "cue", names: [] } };
  expect(piecesOf(rows, lines, change).map(({ names, text, kind, isChanged }) => [names.join(), text, kind, isChanged])).toEqual([
    ["민수", "가자.", undefined, false], ["", "비 오는 거리", undefined, false], ["민수", "너의 이름이", undefined, true],
    ["", "그 여름날", "cue", true], ["지영", "응.", undefined, false],
  ]);
  expect(piecesOf(rows, lines, {}).map(({ names, text }) => ({ names, text }))).toEqual(rows);
  expect(adviceFor(piecesOf(rows, lines, change)[3], lines, Array(5).fill(speech), "cue")).toEqual([]); // 이미 고른 것은 다시 권하지 않는다
});

test("여러 줄의 대사 가운데를 지문으로 바꾸면, 앞뒤는 하던 사람의 대사로 남는다", () => {
  const source = "민수: 가자.\n문을 연다\n어서.";
  const lines = linesFor(source);
  const pieces = piecesOf([{ names: ["민수"], text: "가자. 문을 연다 어서." }], lines, { [lines[1].key]: { kind: "direction", names: [] } });
  expect(pieces.map(({ names, text }) => [names.join(), text])).toEqual([["민수", "가자."], ["", "문을 연다"], ["민수", "어서."]]);
});

test("바꾼 것은 다른 줄을 고쳐도 남고, 같은 글이 여러 번 나와도 그 줄에만 있다", () => {
  const [first, again] = linesFor("가자\n\n가자").map((line) => line.key);
  expect(first).not.toBe(again);
  expect(linesFor("민수: 응.\n\n가자\n\n가자").map((line) => line.key).slice(1)).toEqual([first, again]);
});

test("누구의 대사인지는 바로 앞에서 말하던 사람으로 짐작한다", () => {
  const lines = linesFor(lyrics);
  const isPerson = (name) => name !== "장소";
  expect(speakerAt(1, lines, rows, {}, ["민수", "지영"], isPerson)).toEqual(["민수"]);
  expect(speakerAt(2, lines, rows, { [lines[1].key]: { kind: "speech", names: ["지영"] } }, ["민수", "지영"], isPerson)).toEqual(["지영"]);
  expect(speakerAt(0, lines, rows, {}, ["민수", "지영"], isPerson)).toEqual([]);
  // 규칙이 버린, 이름만 있는 줄도 본다
  const alone = [{ text: "", name: "[민수, 지 영]", row: null }, { text: "가자", name: null, row: 0 }];
  expect(speakerAt(1, alone, [{ names: [], text: "가자" }], {}, ["민수", "지영"], isPerson)).toEqual(["민수", "지영"]);
  // 이름이 아니라 머리말이면 지나친다
  expect(speakerAt(1, [{ text: "거실", name: "장소", row: 0 }, { text: "가자", name: null, row: 1 }], [{ names: ["장소"], text: "거실" }, { names: [], text: "가자" }], {}, [], isPerson)).toEqual([]);
});

test("노래하는 사람을 괄호로만 적은 줄도 본다", () => {
  const who = (tag) => {
    const lines = linesFor(`김민수: 가자.\n\n(${tag})\n\n비 오는 거리`);
    const found = [{ names: ["김민수"], text: "가자." }, { names: [], text: `(${tag})` }, { names: [], text: "비 오는 거리" }];
    return speakerAt(2, lines, found, {}, ["김민수", "박지영"], () => true);
  };
  expect(who("박지영")).toEqual(["박지영"]);
  expect(who("지영 / 민수")).toEqual(["박지영", "김민수"]); // 성을 뺀 이름
  expect(who("지영, 창가로 간다")).toEqual(["김민수"]); // 이름만 있는 것이 아니면 지문이다
});

test("낱말 중간에 잘린 줄의 뒷부분만 따로 떼라고 권하지 않는다", () => {
  const source = "민수: 나는 오래도록 이 도시의 가장 높은 지붕 위에서 새벽을 기다려 왔\n다. 이제 곧 해가 뜬다.\n민수, 창문을 연다.";
  const lines = linesFor(source).map((line) => ({ ...line, row: 0 })); // 규칙이 한 덩어리로 묶었다고 하자
  const piece = piecesOf([{ names: ["민수"], text: "" }], lines, {})[0];
  expect(lines.map((line) => line.isCut)).toEqual([true, false, false]);
  expect(adviceFor(piece, lines, [speech, note, note], "speech")).toEqual([{ kind: "direction", at: [2] }]);
});

test("윗줄에 이으면 윗줄의 사람과 종류를 따른다", () => {
  const lines = linesFor("민수: 나는 오래 살아남아\n\n왔다\n\n문이 열린다");
  const found = [{ names: ["민수"], text: "나는 오래 살아남아" }, { names: [], text: "왔다" }, { names: [], text: "문이 열린다" }];
  const join = { kind: "join" };
  const pieces = piecesOf(found, lines, { [lines[1].key]: join });
  expect(pieces.map(({ names, text, at }) => [names.join(), text, at])).toEqual([["민수", "나는 오래 살아남아 왔다", [0, 1]], ["", "문이 열린다", [2]]]);
  expect(found[0].text).toBe("나는 오래 살아남아"); // 원래 것은 그대로다
  expect(piecesOf(found, lines, { [lines[0].key]: join })[0].names).toEqual(["민수"]); // 맨 윗줄은 이을 곳이 없다
});

test("같은 사람의 대사로 바꾼 줄은 옆줄과 한 덩어리다", () => {
  const lines = linesFor("민수: 나는\n오래\n살아남아 왔다");
  const change = Object.fromEntries([1, 2].map((i) => [lines[i].key, { kind: "speech", names: ["민수"] }]));
  expect(piecesOf([{ names: ["민수"], text: "나는 오래 살아남아 왔다" }], lines, change)).toHaveLength(1);
});

test("직접 추가한 이름도 줄에서 떼고 읽는다", () => {
  const lines = linesFor("민수: 누구세요?\n지영: 저예요.\n경비 문 닫아요.", ["경비"], ["경비"]);
  expect(lines.map(({ name, text, row }) => [name, text, row])).toEqual([["민수", "누구세요?", 0], ["지영", "저예요.", 1], ["경비", "문 닫아요.", 2]]);
  const song = linesFor("민수: 가자.\n\n(경비 / 민수)\n새벽이 오면\n<경비> 문 닫아요.\n경비 - 어서요.\n(경비)", ["경비"], ["경비"]);
  expect(song.map(({ name, text, row }) => [name, text, row])).toEqual([["민수", "가자.", 0], ["경비, 민수", "", 1], [null, "새벽이 오면", 1], ["경비", "문 닫아요.", 2], ["경비", "어서요.", 3], ["(경비)", "", null]]);
});

test("(이름 이름) 줄을 부르는 사람으로 읽어도 줄과 덩어리가 맞는다", () => {
  const song = linesFor("민수: 가자.\n지영: 그래.\n\n(민수)\n새벽이 오면\n(지영 민수)\n떠나네\n멀리\n(지영)\n안녕");
  expect(song.slice(2).map(({ name, text, row }) => [name, text, row])).toEqual([["민수", "", 2], [null, "새벽이 오면", 2], ["지영, 민수", "", 3], [null, "떠나네", 3], [null, "멀리", 3], ["지영", "", 4], [null, "안녕", 4]]);
});
