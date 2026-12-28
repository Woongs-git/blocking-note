import { expect, test } from "vitest";
import { groupMove, line, move, showWith } from "./fixtures.js";
import { canReceive, fileNameOf, readShowFile, showFileText } from "../show/showFile.js";

const show = showWith(
  [
    move("m", "a", 0, 1), line("l", "b", 0, 1), { ...line("fx", null, 1, 1), kind: "cue" }, groupMove("g1", "g", ["a", "b"], 1, 1, [0, 0], [1, 0]),
    { id: "s1", type: "song", name: "노래", t: 0, d: 5, from: 2, full: 30, file: "f1", bpm: 75, firstBeat: 1.5, marks: [{ at: 3, name: "후렴" }] },
  ],
  { groups: [{ id: "g", name: "앙상블", color: "#475063", memberIds: ["a", "b"] }] },
);

test("내보낸 글을 불러오면 새 이름표(id)를 받은 똑같은 공연이다", () => {
  expect(readShowFile(showFileText(show), "new", [])).toEqual({ ...show, id: "new" });
});

test("같은 제목의 공연이 있으면 제목 뒤에 번호를 붙인다", () => {
  const titleWith = (titles) => readShowFile(showFileText(show), "new", titles).title;
  expect(titleWith(["맥베스"])).toBe("햄릿");
  expect(titleWith(["햄릿"])).toBe("햄릿 (2)");
  expect(titleWith(["햄릿", "햄릿 (2)"])).toBe("햄릿 (3)");
});

test("공연 파일이 아니거나 망가졌으면 받지 않는다", () => {
  const text = showFileText(show);
  for (const wrong of ["", "안녕하세요", "null", "[]", '{"show":{}}', text.slice(0, -5), text.replace('"blocking-note"', '"other"'), text.replace('"version":2', '"version":3'), text.replace('"t":0', '"t":"0"')]) {
    expect(readShowFile(wrong, "new", [])).toBe(null);
  }
});

test("제목에 파일 이름으로 못 쓰는 글자가 있으면 바꾼다", () => {
  expect(fileNameOf({ title: "햄릿" })).toBe("햄릿 블로킹.json");
  expect(fileNameOf({ title: "로미오/줄리엣: 1막?" })).toBe("로미오 줄리엣 1막 블로킹.json");
  expect(fileNameOf({ title: "..." })).toBe("공연 블로킹.json");
});

test("열면 화면이 멈추거나 밖으로 연결될 수 있는 파일은 받지 않는다", () => {
  const read = (change) => { const copy = structuredClone(show); change(copy); return readShowFile(showFileText(copy), "new", []); };
  expect(read((s) => { s.people[0].mark = "1"; })).not.toBe(null);
  expect(read((s) => { s.people[0].mark = {}; })).toBe(null);
  expect(read((s) => { s.people[0].color = "url(https://example.com/a.png)"; })).toBe(null);
  expect(read((s) => { s.groups[0].color = "red"; })).toBe(null);
  expect(read((s) => { s.acts[0].items[1].memberIds = ["zz"]; })).toBe(null); // 한 사람의 막대에 없는 사람들
  expect(read((s) => { s.acts[0].items[4].d = 1e13; })).toBe(null);
  expect(read((s) => { s.acts[0].items[4].firstBeat = "x"; })).toBe(null);
});

test("대도구의 색에 다른 사이트의 주소가 있으면 받지 않는다", () => {
  const read = (piece) => { const copy = structuredClone(show); copy.acts[0].setPieces = [{ id: "p", name: "단상", x: 0, y: 0, ...piece }]; return readShowFile(showFileText(copy), "new", []); };
  expect(read({})).not.toBe(null); // 앱이 만드는 대도구에는 색이 없다
  expect(read({ color: "url(https://example.com/a.png)" })).toBe(null);
});

test("지나치게 겹겹이 싸인 공연은 받지 않는다", () => {
  const wrapped = (depth) => { const extra = JSON.parse("[".repeat(depth) + "]".repeat(depth)); return { ...show, extra }; };
  expect(readShowFile(showFileText(wrapped(10)), "new", [])).not.toBe(null); // 새 버전이 칸을 더할 여유
  expect(readShowFile(showFileText(wrapped(500)), "new", [])).toBe(null);
  expect(canReceive(wrapped(500), show.id)).toBe(false);
});

test("옛 모양의 음악(act.music)도 바꾼 다음의 길이로 확인한다", () => {
  const old = (length) => { const copy = structuredClone(show); copy.acts[0].items = []; copy.acts[0].music = { id: "m1", name: "노래", length }; return readShowFile(showFileText(copy), "new", []); };
  expect(old(100).acts[0].items[0]).toMatchObject({ type: "song", name: "노래" });
  expect(old(1e13)).toBe(null);
});

test("서버에서 받은 공연도 읽을 수 있고 안전한 것만 받는다", () => {
  expect(canReceive(show, show.id)).toBe(true);
  expect(canReceive(show, "다른 id")).toBe(false);
  expect(canReceive({ ...show, acts: "새 버전의 모양" }, show.id)).toBe(false);
  expect(canReceive({ ...show, people: show.people.map((p) => ({ ...p, color: "url(https://example.com)" })) }, show.id)).toBe(false);
  expect(canReceive(null, show.id)).toBe(false);
});
