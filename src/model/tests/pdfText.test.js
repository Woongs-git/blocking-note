import { expect, test } from "vitest";
import { addPdfText, dropPdfText, emptyPages, isUnreadable, joinPages, markCuts, pageLines, seenText, takePdfText } from "../script/pdfText.js";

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

// 가져온 차례대로 넣은 창의 상태
const taken = (...texts) => texts.reduce(takePdfText, { text: "", imports: [] });

test("가져온 글을 삭제하면 가져오기 전으로 돌아간다", () => {
  expect(dropPdfText(taken("1쪽"))).toEqual({ text: "", imports: [] });
  expect(dropPdfText(taken("1쪽", "2쪽"))).toEqual(taken("1쪽")); // 2쪽이 1쪽을 바꿔 놓았다
});

test("가져온 글을 삭제해도 직접 적은 글은 남는다", () => {
  const typed = { ...taken("1쪽"), text: "앞글\n1쪽\n뒷글" };
  expect(dropPdfText(typed)).toEqual({ text: "앞글\n\n뒷글", imports: [] });
  const both = takePdfText(typed, "2쪽");
  expect(dropPdfText(both).text).toBe(typed.text);
  expect(dropPdfText({ ...taken("1쪽", "2쪽"), text: "2쪽\n뒷글" })).toEqual({ text: "뒷글", imports: [] }); // 1쪽은 이미 없다
});

test("가져온 글을 고쳤어도 삭제하면 가져오기 전으로 돌아간다", () => {
  expect(dropPdfText({ ...taken("하나\n둘"), text: "하나\n두울" })).toEqual({ text: "", imports: [] });
});

// 줄들을 종이에 놓고 읽는다. "|"로 끝나는 줄은 낱말 가운데서 끊긴 줄(빈칸이 안 그려짐), 나머지는 뒤에 빈칸이 그려진 줄
const read = (lines, end = () => 200) => {
  const pieces = lines.map((line, i) => piece(line.replace("|", ""), 0, 700 - i * 15, end(i)));
  return joinPages([pageLines(markCuts(pieces, lines.map((line) => (line.endsWith("|") ? line.slice(0, -1) : `${line} `)).join("")))]);
};

test("줄이 낱말 가운데서 끊겼으면 다음 줄을 빈칸 없이 잇는다", () => {
  expect(read(["수업을 하는데 끝|", "나고 나면 머리가", "아파. 훌륭한 사|", "람이죠."])).toBe("수업을 하는데 끝나고 나면 머리가\n아파. 훌륭한 사람이죠.");
});

test("쪽이 바뀌는 자리에서 끊긴 낱말도 붙인다", () => {
  const page = (lines) => pageLines(markCuts(lines.map((l, i) => piece(l.trim(), 0, 700 - i * 15, 200)), lines.join("")));
  expect(joinPages([page(["하나 ", "둘 ", "겁니"]), page(["다. 그래 ", "셋 ", "넷 "])])).toBe("하나\n둘\n겁니다. 그래\n셋\n넷");
  expect(joinPages([page(["하나", "둘", "셋"]), page(["넷 ", "다섯 ", "여섯 "])])).toBe("하나둘셋넷\n다섯\n여섯"); // 빈칸으로 끝난 줄이 다른 쪽에 있어도 안다
});

test("끊긴 낱말인지 확실하지 않으면 줄을 그대로 둔다", () => {
  const same = (lines, end) => expect(read(lines, end)).toBe(lines.join("\n").replaceAll("|", ""));
  same(["우리 집에|", "가자 이제|", "그래 좋아|", "응|"]); // 빈칸이 그려진 줄이 없는 PDF
  same(["하나|", "둘|", "셋|", "넷|", "다섯|", "여섯"]); // 우연히 하나만 있는 PDF
  same(["우리 집에|", "가자 이제", "그래 좋아", "응"], (i) => 100 + i * 20); // 줄 끝이 들쭉날쭉한 PDF
  same(["가자 이제", "그래 좋아", "우리 집에.|", "가자"]); // 문장이 끝난 줄
  same(["가자 이제", "그래 좋아", "우리 집에|", "[민수] 가자"]); // 다음 줄이 이름
  same(["가자 이제", "그래 좋아", "우리 집에|", "민수: 가자"]);
});

test("그려진 글자와 꺼낸 글자가 다르면 아무 줄도 끊긴 것으로 보지 않는다", () => {
  const pieces = [piece("안녕", 0, 700)];
  expect(markCuts(pieces, "반가워")).toEqual(pieces);
});

test("쪽마다 다른 장 제목은 남기고, 같은 제목이 되풀이되면 처음 것만 남긴다", () => {
  expect(joinPages([["1장", "민수: 하나."], ["2장", "민수: 둘."], ["3장", "민수: 셋."]])).toBe("1장\n민수: 하나.\n2장\n민수: 둘.\n3장\n민수: 셋.");
  expect(joinPages([["제1막", "민수: 하나."], ["제1막", "민수: 둘."], ["제2막", "민수: 셋."]])).toBe("제1막\n민수: 하나.\n민수: 둘.\n제2막\n민수: 셋.");
});

test("글자가 없는 쪽의 번호를 알려 준다", () => {
  expect(emptyPages([["민수: 네"], [], ["", ""]], 5)).toEqual([6, 7]);
});

// 필기 앱은 손글씨를 알아본 글자를 안 보이게(그리는 방식 3) 숨겨 둔다
const OPS = { save: 1, restore: 2, setTextRenderingMode: 3, setFont: 4, showText: 5 };
const draw = (...steps) => ({ fnArray: steps.map(([name]) => OPS[name]), argsArray: steps.map(([, ...args]) => args) });
const glyphs = (text) => [...text].map((unicode) => ({ unicode }));

test("필기 앱이 숨겨 둔 손글씨는 읽지 않는다", () => {
  const items = [{ str: "민수: 가자", fontName: "print" }, { str: "여기서 돌기", fontName: "ink" }, { str: "지영: 응", fontName: "print" }];
  const page = draw(
    ["setFont", "print", 13], ["showText", glyphs("민수: 가자")],
    ["save"], ["setTextRenderingMode", 3], ["setFont", "ink", 20], ["showText", glyphs("여기서 돌기")], ["restore"],
    ["showText", glyphs("지영: 응")],
  );
  const { pieces, drawn } = seenText(items, page, OPS);
  expect(pieces.map((piece) => piece.str)).toEqual(["민수: 가자", "지영: 응"]);
  expect(drawn).toBe("민수: 가자지영: 응");
});

test("숨은 글자만 있는 쪽은 글자를 알아본 스캔본이라서 그대로 읽는다", () => {
  const items = [{ str: "민수: 가자", fontName: "scan" }];
  const page = draw(["setTextRenderingMode", 3], ["setFont", "scan", 13], ["showText", glyphs("민수: 가자")]);
  expect(seenText(items, page, OPS)).toEqual({ pieces: items, drawn: "민수: 가자" });
});
