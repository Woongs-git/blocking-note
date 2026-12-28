import { expect, test } from "vitest";
import { lazyStorage, settingsIn } from "../common/settings.js";

test("설정을 기억하고, 없으면 null", () => {
  const data = {};
  const settings = settingsIn(lazyStorage(() => ({ getItem: (key) => data[key] ?? null, setItem: (key, value) => { data[key] = value; } })));
  expect(settings.read("grid")).toBe(null);
  settings.save("grid", "off");
  expect(settings.read("grid")).toBe("off");
});

test("저장소는 이름만 불러도 오류가 날 수 있다. 그래도 멈추지 않는다", () => {
  const settings = settingsIn(lazyStorage(() => { throw new Error("막힘"); }));
  expect(settings.read("grid")).toBe(null);
  expect(() => settings.save("grid", "off")).not.toThrow();
});
