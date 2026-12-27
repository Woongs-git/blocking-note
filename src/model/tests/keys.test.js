import { expect, test } from "vitest";
import { isEnter, isTextField } from "../keys.js";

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
