import { expect, test } from "vitest";
import { addPdfText, isUnreadable, joinPages, pageLines } from "../pdfText.js";

// 글자 크기가 10인 조각. x, y는 종이 위의 자리이고 y는 위로 갈수록 크다
const piece = (str, x, y, width = str.length * 10) => ({ str, width, height: 10, transform: [10, 0, 0, 10, x, y] });

test("같은 높이의 조각을 왼쪽부터 한 줄로 모은다", () => {
  expect(pageLines([piece("집에.", 100, 680), piece("어디", 100, 700), piece("가?", 124, 700.4), piece("지영:", 50, 680), piece("민수:", 50, 700)])).toEqual([
    "민수:\t어디 가?", "지영:\t집에.",
  ]);
});

test("붙어 있는 조각은 붙이고, 조금 떨어지면 띄운다", () => {
  expect(pageLines([piece("안", 0, 700), piece("녕", 10, 700), piece("민수", 24, 700)])).toEqual(["안녕 민수"]);
  expect(pageLines([piece("안녕 ", 0, 700, 24), piece(" ", 24, 700, 4), piece("민수", 24, 700)])).toEqual(["안녕 민수"]);
});

test("줄 사이가 넓게 벌어지면 빈 줄을 둔다", () => {
  const pieces = [piece("하나", 0, 700), piece("둘", 0, 685), piece("셋", 0, 670), piece("넷", 0, 630)];
  expect(pageLines(pieces)).toEqual(["하나", "둘", "셋", "", "넷"]);
});

test("비스듬한 글자(워터마크)와 빈 조각은 뺀다", () => {
  const mark = { str: "연습용", width: 30, height: 10, transform: [7, 7, -7, 7, 0, 700] };
  expect(pageLines([mark, piece(" ", 0, 650), piece("민수", 0, 700)])).toEqual(["민수"]);
  expect(pageLines([])).toEqual([]);
});

test("쪽을 잇고, 쪽마다 되풀이되는 머리글과 바닥글은 뺀다", () => {
  const pages = [["햄릿 대본", "민수: 안녕", "1쪽"], ["햄릿 대본", "반가워.", "2쪽"], ["햄릿 대본", "지영: 응", "3쪽"]];
  expect(joinPages(pages)).toBe("민수: 안녕\n반가워.\n지영: 응");
  expect(joinPages([["민수: 네", "가자"], ["지영: 네", "싫어"]])).toBe("민수: 네\n가자\n지영: 네\n싫어");
  expect(joinPages([["민수: 네", "가자"], ["민수: 네", "싫어"]])).toBe("민수: 네\n가자\n민수: 네\n싫어"); // 대사는 되풀이돼도 남긴다
  expect(joinPages([["민수: 네"]])).toBe("민수: 네");
});

test("글자가 깨져서 나오는 PDF를 알아본다", () => {
  expect(isUnreadable("민수: 안녕\t그래\n")).toBe(false);
  expect(isUnreadable("\uE001\uE002\uFFFD a")).toBe(true);
});

test("띄어쓰기 자리의 안 보이는 기호는 빈칸으로 바꾼다", () => {
  expect(pageLines([piece("어디\u0001가?", 0, 700)])).toEqual(["어디 가?"]);
});

test("바닥글을 뺀 자리에 빈 줄을 남기지 않아 쪽을 넘는 대사가 이어진다", () => {
  expect(joinPages([["대본", "", "민수: 오늘은", "", "- 1 -"], ["대본", "", "같이 가자.", "", "- 2 -"]])).toBe("민수: 오늘은\n같이 가자.");
});

test("쪽 가운데에도 나오는 줄과 아는 배역 이름은 머리글이 아니다", () => {
  expect(joinPages([["민수", "안녕", "민수", "응"], ["민수", "가자", "좋아"]])).toBe("민수\n안녕\n민수\n응\n민수\n가자\n좋아");
  expect(joinPages([["민 수", "안녕"], ["민 수", "가자"]], ["민수"])).toBe("민 수\n안녕\n민 수\n가자");
  expect(joinPages([["햄릿", "안녕"], ["햄릿", "가자"]], ["민수"])).toBe("안녕\n가자");
});

test("가져온 글을 직접 고쳤으면 지우지 않고 뒤에 잇는다", () => {
  expect(addPdfText("", "", "새 글")).toBe("새 글");
  expect(addPdfText("전에 가져온 글", "전에 가져온 글", "새 글")).toBe("새 글");
  expect(addPdfText("고친 글\n", "전에 가져온 글", "새 글")).toBe("고친 글\n\n새 글");
});
