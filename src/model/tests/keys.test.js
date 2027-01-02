import { expect, test } from "vitest";
import { hasOwnUndo, isCommand, isEnter, isTextField, keyNames } from "../common/keys.js";

test("한글을 조합하는 중의 Enter는 무시한다", () => {
  expect(isEnter({ key: "Enter", isComposing: false, keyCode: 13 })).toBe(true);
  expect(isEnter({ key: "Enter", isComposing: true, keyCode: 229 })).toBe(false);
  expect(isEnter({ key: "Enter", isComposing: false, keyCode: 229 })).toBe(false); // 사파리
  expect(isEnter({ key: "a", isComposing: false, keyCode: 65 })).toBe(false);
});

test("글자를 적는 칸만 자판을 양보한다. 체크 칸과 버튼은 아니다", () => {
  expect(isTextField({ tagName: "INPUT", type: "text" })).toBe(true);
  expect(isTextField({ tagName: "INPUT", type: "number" })).toBe(true);
  expect(isTextField({ tagName: "TEXTAREA" })).toBe(true);
  expect(isTextField({ tagName: "INPUT", type: "checkbox" })).toBe(false);
  expect(isTextField({ tagName: "BUTTON" })).toBe(false);
});

test("키 이름은 쓰는 컴퓨터에 맞게 보여 준다", () => {
  expect(keyNames("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36")).toEqual({ command: "⌘", undo: "⌘Z", save: "⌘S", copy: "⌘C", paste: "⌘V" });
  expect(keyNames("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")).toEqual({ command: "Ctrl", undo: "Ctrl+Z", save: "Ctrl+S", copy: "Ctrl+C", paste: "Ctrl+V" });
});

test("맥의 ⌘와 윈도우의 Ctrl을 같은 키로 받는다", () => {
  expect(isCommand({ metaKey: true, ctrlKey: false })).toBe(true);
  expect(isCommand({ metaKey: false, ctrlKey: true })).toBe(true);
  expect(isCommand({ metaKey: false, ctrlKey: false, altKey: true, shiftKey: true })).toBe(false);
});

test("글을 다 지운 칸에서도 되돌리기는 글자부터 되돌린다. 처음부터 빈 칸이면 앱이 되돌린다", () => {
  const field = (value, defaultValue = "", saved) => ({ value, defaultValue, dataset: { saved } });
  expect(hasOwnUndo(field("안녕"))).toBe(true);
  expect(hasOwnUndo(field("", "", "저장된 대사"))).toBe(true);
  expect(hasOwnUndo(field("", "저장된 메모"))).toBe(true);
  expect(hasOwnUndo(field(""))).toBe(false);
});
