import { expect, test } from "vitest";
import { showWith } from "./fixtures.js";
import { moveOldShows, showsKey, syncKey } from "../show/account.js";
import { loadShows, peekShows, removeShow, saveShow } from "../show/storage.js";
import { readSync, toSend } from "../show/sync.js";

// room: 저장소에 들어가는 글자 수. 넘치면 진짜 브라우저처럼 오류를 낸다
function memory(values = {}, room = Infinity) {
  return {
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      const size = Object.entries({ ...values, [key]: value }).reduce((sum, [k, v]) => sum + k.length + v.length, 0);
      if (size > room) throw new Error("가득 참");
      values[key] = value;
    },
  };
}
const OLD = JSON.stringify({ version: 2, shows: [{ ...showWith([]), id: "a" }] });

test("옛 공연을 첫 계정에만 옮기고 원래 기록은 남긴다", () => {
  const s = memory({ "blocking-note-shows": OLD });
  expect(moveOldShows(s, 1)).toBe("blocking-note-shows-1");
  expect(s.getItem("blocking-note-shows-1")).toBe(OLD);
  expect(s.getItem("blocking-note-shows")).toBe(OLD);
  expect(toSend(readSync(s, syncKey(1)), ["a"])).toEqual([{ id: "a", kind: "put", base: 0 }]); // 모두 올릴 것으로 본다
  expect(moveOldShows(s, 2)).toBe("blocking-note-shows-2");
  expect(s.getItem("blocking-note-shows-2")).toBe(null);
});

test("한 번 옮긴 뒤에는 다시 옮기지 않아서, 그 뒤에 고친 것을 덮지 않는다", () => {
  const s = memory({ "blocking-note-shows": OLD });
  const key = moveOldShows(s, 1);
  saveShow(s, { ...showWith([]), id: "a", title: "고침" }, 5, key);
  expect(moveOldShows(s, 1)).toBe(key);
  expect(loadShows(s, 9, key).shows[0].title).toBe("고침");
  expect(s.getItem("blocking-note-shows")).toBe(OLD);
});

test("옮길 자리가 모자라면 첫 계정은 옛 목록을 그대로 쓰고, 다음 계정에는 보이지 않는다", () => {
  const s = memory({ "blocking-note-shows": OLD }, OLD.length + 150);
  expect(moveOldShows(s, 1)).toBe("blocking-note-shows");
  expect(moveOldShows(s, 1)).toBe("blocking-note-shows");
  expect(moveOldShows(s, 2)).toBe("blocking-note-shows-2");
  expect(s.getItem("blocking-note-shows")).toBe(OLD);
});

test("옛 공연이 없거나 저장소를 쓸 수 없으면 새 이름만 알려 준다", () => {
  expect(moveOldShows(memory(), 3)).toBe(showsKey(3));
  const blocked = { getItem: () => { throw new Error("막힘"); }, setItem: () => { throw new Error("막힘"); } };
  expect(moveOldShows(blocked, 3)).toBe(showsKey(3));
});

test("계정마다 공연이 섞이지 않는다", () => {
  const s = memory();
  const titles = (key) => peekShows(s, key).shows.map((x) => x.title);
  saveShow(s, { ...showWith([]), id: "a", title: "가의 것" }, 1, showsKey(1));
  saveShow(s, { ...showWith([]), id: "a", title: "나의 것" }, 1, showsKey(2));
  expect(titles(showsKey(1))).toEqual(["가의 것"]);
  removeShow(s, "a", showsKey(1));
  expect(titles(showsKey(1))).toEqual([]);
  expect(titles(showsKey(2))).toEqual(["나의 것"]);
  expect(s.getItem("blocking-note-shows")).toBe(null);
});
