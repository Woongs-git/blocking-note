// 파이썬(PyTorch)으로 낸 답과 JS로 낸 답이 같은지. 자료는 ai/export_app.py example이 만든다
import { expect, test } from "vitest";
import example from "./lineModel.example.json";
import { chancesOf, readModels } from "../script/lineModel.js";
import { signed } from "../script/review.js";

test("줄마다 확률이 파이썬과 같다", () => {
  const models = readModels(example, Float32Array.from(example.numbers));
  expect(models).toHaveLength(2);
  for (const { lines, chances } of example.scripts) {
    models.forEach((model, i) => {
      const wanted = chances[i].filter(Boolean); // 빈 줄은 답이 없다
      const got = chancesOf(model, signed(lines));
      expect(got).toHaveLength(wanted.length);
      got.flat().forEach((chance, k) => expect(chance).toBeCloseTo(wanted.flat()[k], 5));
      expect(chancesOf(model, signed(lines))).toEqual(got); // 기억해 둔 줄을 다시 써도 같다
    });
  }
});

test("숫자의 개수가 모양과 다르면 읽지 않는다", () => {
  expect(() => readModels(example, Float32Array.from(example.numbers.slice(1)))).toThrow();
});
