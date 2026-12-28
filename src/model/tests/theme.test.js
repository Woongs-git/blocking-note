import { expect, test } from "vitest";
import { THEMES, nextTheme, readTheme, saveTheme } from "../common/theme.js";

const memory = () => {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
};
const blocked = { getItem: () => { throw new Error("막힘"); }, setItem: () => { throw new Error("막힘"); } };

test("처음에는 다크이고, 고른 색을 기억한다", () => {
  const storage = memory();
  expect(readTheme(storage)).toBe("backstage");
  saveTheme(storage, "studio");
  expect(readTheme(storage)).toBe("studio");
});

test("저장된 이름이 이상하거나 저장소를 쓸 수 없어도 화면은 열린다", () => {
  const storage = memory();
  saveTheme(storage, "없는 색");
  expect(readTheme(storage)).toBe("backstage");
  expect(readTheme(blocked)).toBe("backstage");
  expect(() => saveTheme(blocked, "studio")).not.toThrow();
});

test("누를 때마다 대본, 극장, 다크를 차례로 돈다", () => {
  expect(THEMES[nextTheme("studio")]).toBe("극장");
  expect(THEMES[nextTheme("theater")]).toBe("다크");
  expect(THEMES[nextTheme("backstage")]).toBe("대본");
});
