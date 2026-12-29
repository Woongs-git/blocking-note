import { expect, test } from "vitest";
import { bubbleSpot, chooseSide, noteY, pageAt, pagesOf, speechAt, wrapText } from "../stage/bubble.js";
import { line } from "./fixtures.js";

test("긴 대사는 띄어쓴 곳에서 줄을 나누고, 넘치면 …으로 줄인다", () => {
  expect(wrapText("누구세요?", 10, 3)).toEqual(["누구세요?"]);
  expect(wrapText("지금 밖에 비가 와요", 6, 3)).toEqual(["지금 밖에", "비가 와요"]);
  expect(wrapText("가나다라마바사", 3, 3)).toEqual(["가나다", "라마바", "사"]);
  expect(wrapText("하나 둘셋 넷넷 다섯", 3, 2)).toEqual(["하나", "둘셋…"]);
});

test("긴 대사는 두 줄씩 나눠, 말하는 만큼 다음 글로 넘어간다", () => {
  const pages = pagesOf(["가나다", "라마바", "사아자", "차카타", "파"], 2);
  expect(pages).toEqual([["가나다", "라마바…"], ["사아자", "차카타…"], ["파"]]);
  expect(pageAt(pages, 0)).toBe(pages[0]);
  expect(pageAt(pages, 0.5)).toBe(pages[1]);
  expect(pageAt(pages, 0.85)).toBe(pages[2]); // 한 글자만 남아도 읽을 틈이 있다
  expect(pageAt(pages, 1)).toBe(pages[2]);
  expect(pagesOf(["네"], 2)).toEqual([["네"]]);
});

test("지금 하는 말을 모은다. 같은 말은 하나로, 지문은 따로", () => {
  const items = [line("x", "a", 0, 2, "안녕"), line("y", "b", 0, 2, "안녕"), line("z", "c", 1, 2, "뭐?"), line("n", null, 0, 2, "(조명)")];
  const ids = (speech) => ({ bubbles: speech.bubbles.map((b) => b.map((l) => l.id)), notes: speech.notes.map((l) => l.id) });
  expect(ids(speechAt(items, 1))).toEqual({ bubbles: [["x", "y"], ["z"]], notes: ["n"] });
  expect(ids(speechAt(items, 2))).toEqual({ bubbles: [["z"]], notes: [] });
  expect(ids(speechAt(items, 3))).toEqual({ bubbles: [], notes: [] });
});

const size = { width: 100, height: 40 };
const bounds = { left: -200, right: 200, top: 0, bottom: 300 };

test("말풍선은 화면 밖으로 나가지 않는다", () => {
  expect(bubbleSpot("up", size, { x: 0, y: 150 }, 20, bounds)).toEqual({ x: -50, y: 90 });
  expect(bubbleSpot("up", size, { x: 190, y: 150 }, 20, bounds)).toEqual({ x: 100, y: 90 });
});

test("다른 사람을 가리지 않는 쪽에 띄운다", () => {
  const at = { x: 0, y: 150 };
  const person = (x, y) => ({ x: x - 10, y: y - 10, width: 20, height: 20 });
  expect(chooseSide(size, [{ at, others: [] }], 20, bounds)).toBe("up");
  expect(chooseSide(size, [{ at, others: [person(0, 110)] }], 20, bounds)).toBe("down");
  // 위쪽 끝에 서 있으면 위로 띄운 말풍선이 말하는 사람을 덮는다
  expect(chooseSide(size, [{ at: { x: 0, y: 10 }, others: [person(0, 10)] }], 20, bounds)).toBe("down");
});

test("위아래로 피할 수 없으면 비스듬히 띄워서 걷는 길을 비워 둔다", () => {
  const at = { x: 0, y: 150 };
  const road = Array.from({ length: 10 }, (_, i) => ({ x: -15 - i * 12, y: 155 + i * 6, width: 10, height: 10 })); // 왼쪽 아래로 가는 길
  const above = { x: -60, y: 80, width: 200, height: 30 };
  const toRight = { x: 60, y: 130, width: 30, height: 30 };
  expect(chooseSide(size, [{ at, others: [...road, above, toRight] }], 20, bounds)).toBe("down-right");
});

test("지문은 위쪽에 뜨고, '업' 글자와 겹치면 그 아래로 내려온다", () => {
  expect(noteY(-100, 50)).toBe(-68); // 글자가 멀리 있으면 제자리
  expect(noteY(-100, -78)).toBe(-48); // 기본 화면. 글자 바로 아래
  expect(noteY(-100, -140)).toBe(-68); // 확대해서 글자가 화면 밖에 있다
});
