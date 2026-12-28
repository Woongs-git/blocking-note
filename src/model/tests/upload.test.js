import { expect, test } from "vitest";
import { canReuse, filesIn, isListOld, musicState, toUpload } from "../music/upload.js";

const song = (id, more) => ({ id, type: "song", name: id, t: 0, d: 10, ...more });
const showOf = (...items) => ({ acts: [{ items: [{ id: "l", type: "line", t: 0, d: 1 }] }, { items }] });
const view = { seen: ["a", "b", "gone"], here: ["a", "b"], there: [], refused: {}, trouble: null };

test("나눈 조각과 여러 공연이 함께 쓰는 파일은 한 번만 올린다", () => {
  const cut = showOf(song("a"), song("a2", { file: "a" }));
  expect(filesIn(cut)).toEqual(["a"]);
  expect(toUpload([cut, showOf(song("a"), song("b"))], ["a", "b"], [])).toEqual(["a", "b"]);
});

test("이 컴퓨터에 없거나, 서버에 있거나, 내 공연이 쓰지 않는 파일은 올리지 않는다", () => {
  expect(toUpload([showOf(song("a"), song("b"), song("gone"))], ["a", "b", "other"], ["b"])).toEqual(["a"]);
});

test("음악이 서버까지 간 다음에만 저장됨이라고 한다", () => {
  const show = showOf(song("a"));
  expect(musicState(showOf(), view)).toBe(null); // 음악이 없는 공연
  expect(musicState(show, { ...view, there: null }).state).toBe("sending"); // 아직 서버의 목록을 모른다
  expect(musicState(show, view).state).toBe("sending");
  expect(musicState(show, { ...view, there: ["a"] }).state).toBe("saved");
  expect(musicState(show, { ...view, there: ["a"], trouble: "offline" }).state).toBe("saved"); // 다른 음악의 문제다
  expect(musicState(showOf(song("gone")), view).state).toBe("missing"); // 어디에도 없다
  expect(musicState(showOf(song("new")), view).state).toBe("sending"); // 방금 넣어서 아직 살펴보지 않았다
});

test("올리지 못했으면 까닭을 알린다", () => {
  const show = showOf(song("a"), song("b"));
  expect(musicState(show, { ...view, there: null, trouble: "server" })).toEqual({ state: "local", reason: "서버 오류. 저절로 다시 시도" });
  expect(musicState(show, { ...view, trouble: "offline" })).toEqual({ state: "local", reason: "인터넷 끊김. 저절로 다시 시도" });
  expect(musicState(show, { ...view, refused: { a: "big" } })).toEqual({ state: "sending", reason: undefined }); // b는 아직 가는 중
  expect(musicState(show, { ...view, there: ["b"], refused: { a: "big" } })).toEqual({ state: "local", reason: "50MB가 넘어 이 컴퓨터에만 저장" });
});

test("서버에 있는지 모르는 음악이 있으면 목록을 다시 받는다", () => {
  const shows = [showOf(song("a"), song("far"))];
  expect(isListOld(shows, null, {})).toBe(true);
  expect(isListOld(shows, ["a"], {})).toBe(true); // far는 이 컴퓨터에 없다. 그사이 다른 컴퓨터가 올렸을 수 있다
  expect(isListOld(shows, ["a", "far"], {})).toBe(false);
  expect(isListOld(shows, ["a"], { far: "big" })).toBe(false);
});

test("다시 고른 파일은 어디에도 없다고 확인했을 때만 원래 이름표를 쓴다", () => {
  expect(canReuse("a", [], ["b"])).toBe(true);
  expect(canReuse("a", ["a"], ["b"])).toBe(false); // 이 컴퓨터의 다른 공연이 쓰고 있을 수 있다
  expect(canReuse("a", [], ["a"])).toBe(false); // 서버의 파일은 바뀌지 않아서, 다른 컴퓨터에서는 옛 파일이 들린다
  expect(canReuse("a", [], null)).toBe(false); // 서버에 물어보지 못했다
});
