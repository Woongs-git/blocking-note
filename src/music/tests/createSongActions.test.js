import { expect, test } from "vitest";
import { createSongActions } from "../createSongActions.js";
import { line, showWith } from "../../model/tests/fixtures.js";
import { splitSong } from "../../model/music/songs.js";

const song = { id: "s1", type: "song", name: "노래", t: 10, d: 20 };

// 화면 흉내. seen은 끌기를 시작할 때의 막대들, latest는 그사이 바뀐 막대들
function screen(seen, latest = seen) {
  let show = showWith(latest);
  const editor = { act: showWith(seen).acts[0], now: 20, setPicked() {}, say() {} };
  const actions = createSongActions(editor, {
    changeItems: (fn) => { show = showWith(fn(show.acts[0].items).items); },
    changeShow: (fn) => { show = fn(show, 0); },
    settle() {},
    music: { heard: () => null },
    metronomeSong: seen.find((i) => i.id === "s1"),
  });
  return { actions, items: () => show.acts[0].items };
}

test("음악의 끝을 끄는 사이에 저장된 대사를 옛 글로 되돌리지 않는다", () => {
  const { actions, items } = screen([line("l1", "a", 0, 10, "옛 글"), song], [line("l1", "a", 0, 11, "고친 글"), { ...song, t: 11 }]);
  actions.dropSongEnd(song, "end", 25);
  expect(items()[0].text).toBe("고친 글");
  expect(items()[1]).toMatchObject({ t: 11, d: 15 }); // 대사가 길어져 음악이 밀렸어도 끈 만큼만 자른다
});

test("나눈 음악의 박자를 바꾸면 같은 파일의 조각이 모두 바뀐다", () => {
  const { actions, items } = screen(splitSong([song], "s1", 20, "s2"));
  actions.changeBeat({ bpm: 120 });
  expect(items().map((i) => i.bpm)).toEqual([120, 120]);
});

test("음악을 나누는 사이에 저장된 대사도 그대로 남는다", () => {
  const { actions, items } = screen([line("l1", "a", 0, 10, "옛 글"), song], [line("l1", "a", 0, 11, "고친 글"), { ...song, t: 11 }]);
  actions.splitHere();
  expect(items()[0].text).toBe("고친 글");
  expect(items().slice(1).map((i) => [i.t, i.d])).toEqual([[11, 10], [21, 10]]); // 고른 순간에서 나뉜다
});
