import assert from "node:assert/strict";
import test from "node:test";
import { printedOnly } from "../script_review/printed.mjs";

const item = (str, wide, tall = wide) => ({ str, height: tall, transform: [wide, 0, 0, tall, 0, 0] });

test("인쇄된 글자만 남기고, 크기가 제각각인 손글씨 글자는 뺀다", () => {
  const typed = Array.from({ length: 30 }, () => item("가", 12.7));
  const title = Array.from({ length: 20 }, () => item("제", 20));
  const kept = printedOnly([[...typed, item("손", 89.8, 124.8)], [...title, item("글", 24.2, 22), item("씨", 12.7, 9), item("우연", 31)]]);
  assert.deepEqual(kept.map((page) => page.length), [30, 20]);
});

test("줄바꿈 표시로 쓰는 빈 글자는 남긴다", () => {
  assert.equal(printedOnly([[...Array.from({ length: 30 }, () => item("가", 12)), item("", 0)]])[0].length, 31);
});

test("크기가 거의 같은 손글씨도 빼고, 몇 글자 안 되는 제목은 남긴다", () => {
  const typed = Array.from({ length: 30 }, () => item("가", 12.72));
  assert.deepEqual(printedOnly([[item("작은 제목", 24.6), ...typed, item("선언", 12.7431)], [item("작은 제목", 24.6)]]).map((page) => page.length), [31, 1]);
});
