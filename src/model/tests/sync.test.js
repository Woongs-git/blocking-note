import { expect, test } from "vitest";
import { showWith } from "./fixtures.js";
import { noteAccepted, noteAnswer, noteDropped, noteOpened, noteReceived, noteRemoved, noteSaved, noteRebased, noteSending, readSync, isOutdated, saveState, settle, syncBook, toReceive, toSend } from "../show/sync.js";

test("고친 공연만 보낸다", () => {
  const state = { a: { revision: 3, unsent: true }, b: { revision: 1, unsent: false } };
  expect(toSend(state, ["a", "b"])).toEqual([{ id: "a", kind: "put", base: 3 }]);
});

test("목록에 없다는 까닭만으로 지우지 않는다. 지웠다는 표시가 있어야 한다", () => {
  const state = { a: { revision: 3, unsent: true, removed: false, sent: [] }, b: { revision: 1, unsent: false, removed: false, sent: [] } };
  expect(toSend(state, [])).toEqual([]); // 저장소를 못 읽은 날
  expect(toSend(noteRemoved(state, "a"), [])).toEqual([{ id: "a", kind: "delete", base: 3 }]);
});

test("보내는 사이에 또 고쳤으면 아직 못 보낸 것으로 둔다", () => {
  const sending = noteSending({ a: { revision: 3, unsent: true } }, "a", 100);
  expect(noteAccepted(sending, "a", 4, 100).a).toMatchObject({ revision: 4, unsent: false });
  expect(noteAccepted(sending, "a", 4, 105).a).toMatchObject({ revision: 4, unsent: true });
});

test("답을 못 받은 채 또 보내면 보낸 때를 모두 한 번씩 기억한다", () => {
  let state = noteSaved({}, "a");
  for (const at of [100, 100, 105]) state = noteSending(state, "a", at);
  expect(state.a.sent).toEqual([100, 105]);
  expect(noteAccepted(state, "a", 1, 105).a).toEqual({ revision: 1, unsent: false, removed: false, sent: [], accepted: 105 });
});

test("서버에 올린 적 없는 공연을 지우면 보낼 것이 없다", () => {
  expect(toSend(noteRemoved(noteSaved({}, "a"), "a"), [])).toEqual([]);
  expect(toSend(noteRemoved({}, "a"), [])).toEqual([]);
});

test("올리다가 답을 못 받은 새 공연을 지우면 지우기를 보낸다. 올라갔을 수 있다", () => {
  const state = noteRemoved(noteSending(noteSaved({}, "a"), "a", 100), "a");
  expect(toSend(state, [])).toEqual([{ id: "a", kind: "delete", base: 0 }]);
});

test("지웠다가 되살리면 다시 put으로 보낸다", () => {
  const removed = noteRemoved({ a: { revision: 3, unsent: false, removed: false, sent: [] } }, "a");
  const done = noteAnswer(removed, { id: "a", kind: "delete" }, { status: 200, data: { revision: 4 } }).state;
  expect(toSend(done, [])).toEqual([]);
  expect(toSend(noteSaved(done, "a"), ["a"])).toEqual([{ id: "a", kind: "put", base: 4 }]);
});

test("지우기를 보내는 사이에 되살렸으면 다시 올린다", () => {
  const restored = noteSaved(noteRemoved({ a: { revision: 3, unsent: false, removed: false, sent: [] } }, "a"), "a");
  const { state } = noteAnswer(restored, { id: "a", kind: "delete" }, { status: 200, data: { revision: 4 } }, 200);
  expect(toSend(state, ["a"])).toEqual([{ id: "a", kind: "put", base: 4 }]);
});

test("올리는 사이에 지웠으면 이어서 지우기를 보낸다", () => {
  const removed = noteRemoved(noteSending(noteSaved({}, "a"), "a", 100), "a");
  const { state } = noteAnswer(removed, { id: "a", kind: "put" }, { status: 200, data: { revision: 1 } }, undefined);
  expect(toSend(state, [])).toEqual([{ id: "a", kind: "delete", base: 1 }]);
});

// 409: 서버의 번호가 내가 아는 것과 다르다
const put = { id: "a", kind: "put" };
const conflict = (updatedAt) => ({ status: 409, data: { revision: 4, deleted: false, show: { updatedAt } } });
const twice = noteSending(noteSending({ a: { revision: 3, unsent: true, removed: false, sent: [] } }, "a", 100), "a", 105);

test("409여도 서버의 것이 내가 보낸 것이면 번호만 맞추고 이어서 보낸다", () => {
  const { state, refused } = noteAnswer(twice, put, conflict(100), 105); // 앞의 것(100)은 저장됐는데 답만 못 받았다
  expect(refused).toBe(null);
  expect(toSend(state, ["a"])).toEqual([{ id: "a", kind: "put", base: 4 }]);
  expect(noteAnswer(twice, put, conflict(105), 105).state.a).toMatchObject({ revision: 4, unsent: false });
});

test("보낸 기록을 잃었어도 서버의 것이 지금 것과 같으면 번호만 맞춘다", () => {
  expect(noteAnswer(noteSending({}, "a", 100), put, conflict(100), 100)).toEqual({ state: { a: { revision: 4, unsent: false, removed: false, sent: [], accepted: 100 } }, refused: null });
});

test("다른 컴퓨터에서 고친 것이면 아무것도 바꾸지 않고 못 보낸 것으로 둔다", () => {
  expect(noteAnswer(twice, put, conflict(999), 105)).toEqual({ state: twice, refused: "conflict" });
  const removed = noteRemoved(twice, "a");
  expect(noteAnswer(removed, { id: "a", kind: "delete" }, conflict(999))).toEqual({ state: removed, refused: "conflict" });
});

test("지우려는 공연이 서버에 없으면 지운 것으로 친다", () => {
  const removed = noteRemoved(noteSending({}, "a", 100), "a");
  const answer = { status: 409, data: { revision: 0, deleted: false, show: null } };
  expect(toSend(noteAnswer(removed, { id: "a", kind: "delete" }, answer).state, [])).toEqual([]);
});

test("서버가 받지 않은 까닭을 알려 주고, 못 보낸 것으로 둔다", () => {
  const why = (status) => noteAnswer(twice, put, { status, data: {} }, 105);
  expect([413, 403, 422].map((status) => why(status).refused)).toEqual(["big", "many", "rejected"]);
  expect(why(413).state).toEqual(twice);
});

test("상태는 쓸 때마다 다시 읽어서 다른 탭이 적은 것을 지우지 않는다", () => {
  const values = {};
  const storage = { getItem: (key) => values[key] ?? null, setItem: (key, value) => { values[key] = value; } };
  const [one, other] = [syncBook(storage, "k"), syncBook(storage, "k")];
  one.change("a", (state) => noteSaved(state, "a"));
  other.change("b", (state) => noteSaved(state, "b"));
  one.change("a", (state) => noteSending(state, "a", 1));
  expect(Object.keys(readSync(storage, "k"))).toEqual(["a", "b"]);
});

test("상태를 적을 자리가 없으면 들고 있다가, 자리가 나면 적는다", () => {
  const values = {};
  let full = true;
  const storage = {
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => { if (full) throw new Error("가득 참"); values[key] = value; },
  };
  const book = syncBook(storage, "k");
  book.change("a", (state) => noteSaved(state, "a"));
  expect(toSend(book.read(), ["a"])).toHaveLength(1);
  expect(values.k).toBe(undefined);
  full = false;
  book.change("b", (state) => noteSaved(state, "b"));
  expect(Object.keys(readSync(storage, "k"))).toEqual(["a", "b"]);
});

test("상태가 망가졌으면 처음부터 다시 맞춘다", () => {
  for (const text of ["{", "null", "[]", '"글"']) expect(readSync({ getItem: () => text }, "k")).toEqual({});
});

// ── 받기 ──
const remote = [{ id: "a", revision: 5, deleted: false }];
const synced = (revision) => ({ a: { revision, unsent: false, removed: false, sent: [] } });

test("서버가 더 새로운 공연과 처음 보는 공연만 받는다", () => {
  expect(toReceive({}, remote, ["a"])).toEqual({ get: ["a"], drop: [] });
  expect(toReceive(synced(4), remote, ["a"]).get).toEqual(["a"]);
  expect(toReceive(synced(5), remote, ["a"]).get).toEqual([]);
});

test("못 보낸 것이 있는 공연은 덮지도 빼지도 않는다", () => {
  const nothing = { get: [], drop: [] };
  expect(toReceive(noteSaved(synced(4), "a"), remote, ["a"])).toEqual(nothing);
  expect(toReceive(noteRemoved(synced(4), "a"), remote, ["a"])).toEqual(nothing); // 지우기를 아직 못 보냈다
  expect(toReceive(noteSaved(synced(4), "a"), [{ id: "a", revision: 5, deleted: true }], ["a"])).toEqual(nothing);
});

test("서버에서 지운 공연은 이 컴퓨터의 목록에서도 뺀다", () => {
  const gone = [{ id: "a", revision: 5, deleted: true }];
  expect(toReceive(synced(4), gone, ["a"])).toEqual({ get: [], drop: ["a"] });
  expect(toReceive({}, gone, ["a"])).toEqual({ get: [], drop: [] }); // 받은 적이 없다
  expect(toReceive(noteDropped(synced(4), "a", 5), gone, ["a"])).toEqual({ get: [], drop: [] }); // 이미 뺐다
});

test("서버의 목록에 아예 없는 공연은 건드리지 않는다", () => {
  expect(toReceive(synced(4), [], ["a"])).toEqual({ get: [], drop: [] });
});

test("이 컴퓨터에서 지운 공연을 다른 컴퓨터에서 되살렸으면 다시 받는다", () => {
  expect(toReceive(noteDropped(synced(3), "a", 4), remote, ["a"]).get).toEqual(["a"]);
  expect(noteReceived(noteDropped(synced(3), "a", 4), "a", 5)).toEqual(synced(5));
});

test("받은 뒤에는 보낼 것이 없고, 고치면 받은 번호를 바탕으로 보낸다", () => {
  const received = noteReceived({}, "a", 5);
  expect(toSend(received, ["a"])).toEqual([]);
  expect(toSend(noteSaved(received, "a"), ["a"])).toEqual([{ id: "a", kind: "put", base: 5 }]);
  expect(toSend(noteDropped(received, "a", 6), [])).toEqual([]); // 서버에서 지운 것을 또 지우라고 보내지 않는다
});

test("번호는 맞는데 공연이 목록에서 없어졌으면 다시 받는다", () => {
  expect(toReceive(synced(5), remote, []).get).toEqual(["a"]); // 이 컴퓨터의 기록이 망가져서 빠진 경우
  expect(toReceive(noteDropped(synced(4), "a", 5), remote, []).get).toEqual([]); // 지운 것은 다시 받지 않는다
});

// ── 엇갈림 ── noteAnswer가 "conflict"라고 한 것만 온다
const mine = showWith([], { title: "세자매", updatedAt: 60 });
const theirs = { ...mine, title: "세자매 새 제목", updatedAt: 50 };
const server = { revision: 12, deleted: false, show: theirs };

test("엇갈리면 내 것을 새 공연으로 남기고 원래 자리는 서버의 것으로 둔다", () => {
  const result = settle({ mine, server, id: "new", titles: ["세자매"] });
  expect(result).toEqual({ do: "both", copy: { ...mine, id: "new", title: "세자매 (다른 컴퓨터에서 수정)" }, original: theirs });
});

test("같은 제목이 있으면 번호를 붙이고, 꼬리말을 두 번 붙이지 않는다", () => {
  const titleOf = (title, titles) => settle({ mine: { ...mine, title }, server, id: "new", titles }).copy.title;
  const copied = "세자매 (다른 컴퓨터에서 수정)";
  expect(titleOf("세자매", ["세자매", copied])).toBe(`${copied} (2)`);
  expect(titleOf(copied, [copied])).toBe(`${copied} (2)`);
});

test("서버에서 지워졌거나 서버에 없으면 고친 내 것을 다시 올린다", () => {
  expect(settle({ mine, server: { revision: 12, deleted: true, show: null }, id: "new", titles: [] })).toEqual({ do: "resend" });
  expect(settle({ mine, server: { revision: 0, deleted: false, show: null }, id: "new", titles: [] })).toEqual({ do: "resend" });
  const state = noteSending({ a: { revision: 11, unsent: true, removed: false, sent: [] } }, "a", 60);
  expect(toSend(noteRebased(state, "a", 12), ["a"])).toEqual([{ id: "a", kind: "put", base: 12 }]);
});

test("나는 지웠는데 다른 컴퓨터에서 고쳤으면 고친 것을 받는다", () => {
  expect(settle({ mine: undefined, server: { ...server }, id: "new", titles: [] })).toEqual({ do: "take", original: theirs });
});

test("서버의 것을 읽을 수 없으면 아무것도 바꾸지 않는다", () => {
  const unreadable = { ...server, show: { ...theirs, acts: "새 버전의 모양" } };
  expect(settle({ mine, server: unreadable, id: "new", titles: [] })).toEqual({ do: "wait" });
  expect(settle({ mine: undefined, server: unreadable, id: "new", titles: [] })).toEqual({ do: "wait" });
});

test("저장 버튼은 서버까지 간 다음에만 저장됨이라고 한다", () => {
  const fine = { unsaved: false, unsent: false, stuck: false };
  expect(saveState(fine)).toBe("saved");
  expect(saveState({ ...fine, unsent: true })).toBe("sending");
  expect(saveState({ ...fine, unsent: true, stuck: true })).toBe("local"); // 서버가 꺼졌거나 받지 않았다
  expect(saveState({ ...fine, stuck: true })).toBe("saved"); // 다른 공연을 못 보낸 것이다
  expect(saveState({ unsaved: true, unsent: true, stuck: true })).toBe("failed"); // 브라우저에도 적지 못했다
});

// ── 브라우저에 자리가 없어서, 서버만 새 내용(200)을 받고 이 컴퓨터에는 옛 내용(100)이 남은 채로 닫았다 ──
const onlyServerHas200 = noteAccepted(noteSending({ a: { revision: 4, unsent: true, removed: false, sent: [] } }, "a", 200), "a", 5, 200);

test("이 컴퓨터의 것이 옛것이면 다시 열 때 서버의 것을 받는다", () => {
  const opened = noteOpened(onlyServerHas200, "a", 100);
  expect(toSend(opened, ["a"])).toEqual([]);
  expect(toReceive(opened, remote, ["a"]).get).toEqual(["a"]);
  expect(saveState({ unsaved: false, unsent: false, stuck: false, behind: opened.a.revision === 0 })).toBe("behind"); // 받기 전에는 저장됨이라고 하지 않는다
});

test("옛것을 고쳤어도 서버의 새 내용을 덮지 않는다", () => {
  const edited = noteSaved(noteOpened(onlyServerHas200, "a", 100), "a"); // 받기 전에 고쳤다
  expect(toSend(edited, ["a"])[0].base).toBe(0); // 서버의 번호와 달라서 409가 온다
  expect(noteAnswer(noteSending(edited, "a", 300), put, conflict(200), 300).refused).toBe("conflict"); // 둘 다 남긴다

  const alsoUnsent = noteOpened(noteSaved(onlyServerHas200, "a"), "a", 100); // 그 뒤에 또 고친 것은 아무 데도 못 적었다
  expect(toSend(alsoUnsent, ["a"])[0].base).toBe(0);

  const noAnswer = noteOpened(noteSending({ a: { revision: 4, unsent: true, removed: false, sent: [] } }, "a", 200), "a", 100); // 보냈는데 답을 못 받았다
  expect(noteAnswer(noteSending(noAnswer, "a", 300), put, conflict(200), 300).refused).toBe("conflict");
});

test("이 컴퓨터의 것이 맞으면 열 때 아무것도 바꾸지 않는다", () => {
  const edited = noteSaved(onlyServerHas200, "a");
  const received = noteReceived(onlyServerHas200, "a", 6);
  expect(noteOpened(onlyServerHas200, "a", 200)).toBe(onlyServerHas200);
  expect(noteOpened(edited, "a", 300)).toBe(edited);
  expect(noteOpened(received, "a", 150)).toBe(received); // 다른 컴퓨터의 시계는 다를 수 있다
  expect(noteOpened({}, "a", 100)).toEqual({});
});

test("이 컴퓨터의 것이 더 새것인데 못 보낸 표시가 없으면, 서버의 것으로 덮지 않고 둘 다 남긴다", () => {
  const opened = noteOpened(onlyServerHas200, "a", 300); // 자리가 없어서 공연만 적히고 "못 보냄"은 적히지 않았다
  expect(toReceive(opened, remote, ["a"]).get).toEqual([]);
  expect(toSend(opened, ["a"])).toEqual([{ id: "a", kind: "put", base: 0 }]);
  expect(noteAnswer(noteSending(opened, "a", 300), put, conflict(200), 300).refused).toBe("conflict");
});

test("옛것을 보고 있던 탭에서 고치면 서버의 새 내용을 덮지 않는다", () => {
  expect(toSend(noteSaved(onlyServerHas200, "a", 100), ["a"])[0].base).toBe(0);
  expect(toSend(noteSaved(onlyServerHas200, "a", 200), ["a"])[0].base).toBe(5); // 새것을 보고 고쳤으면 그대로 보낸다
  const twiceEdited = noteSaved(noteSaved(onlyServerHas200, "a", 100), "a", 300);
  expect(toSend(twiceEdited, ["a"])[0].base).toBe(0); // 이어서 고쳐도 마찬가지다
});

test("다른 탭이 고친 표시를 보고, 옛것을 든 탭이 대신 보내지 않는다", () => {
  const edited = noteSaved(onlyServerHas200, "a", 200);
  expect(isOutdated(edited, "a", 100)).toBe(true);
  expect(isOutdated(edited, "a", 300)).toBe(false);
  expect(isOutdated(noteOpened(onlyServerHas200, "a", 100), "a", 100)).toBe(false); // 번호가 0이면 보내도 409가 와서 덮지 않는다
  expect(isOutdated({}, "a", 100)).toBe(false);
});

test("옛것인 줄 알고 번호를 0으로 내린 공연도 지우면 서버에 알린다", () => {
  const removed = noteRemoved(noteOpened(onlyServerHas200, "a", 100), "a");
  expect(toSend(removed, [])).toEqual([{ id: "a", kind: "delete", base: 0 }]);
  const answer = noteAnswer(removed, { id: "a", kind: "delete" }, conflict(200));
  expect(answer.refused).toBe("conflict"); // 못 본 새 내용이 있으니 한 번은 되살려서 보여 준다
  const again = noteRemoved(noteReceived(answer.state, "a", 5), "a");
  expect(toSend(again, [])).toEqual([{ id: "a", kind: "delete", base: 5 }]);
});

test("다른 컴퓨터에서 지운 공연을 다시 올리기로 하면, 옛것이라며 멈추지 않고 보낸다", () => {
  const edited = noteSaved(noteOpened(noteSaved(onlyServerHas200, "a"), "a", 100), "a");
  const rebased = noteRebased(edited, "a", 12);
  expect(isOutdated(rebased, "a", 100)).toBe(false);
  expect(toSend(rebased, ["a"])).toEqual([{ id: "a", kind: "put", base: 12 }]);
});
