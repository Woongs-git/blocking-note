import { useEffect, useRef, useState } from "react";
import { storage } from "../common/browserStorage.js";
import { fillKinds } from "../model/flow/notes.js";
import { fillSongs } from "../model/music/songs.js";
import { moveOldShows, syncKey } from "../model/show/account.js";
import { mergeShows, stillRemoved } from "../model/show/shows.js";
import { noteOpened, noteRemoved, noteSaved, syncBook } from "../model/show/sync.js";
import { loadShows, peekShows, removeShow, saveAgain, saveShow } from "../model/show/storage.js";

// 전에 적은 공연은 지문과 음향·조명이 나뉘어 있지 않아서, 읽을 때 나눈다
const fill = (stored) => ({ ...stored, shows: stored.shows.map(fillKinds).map(fillSongs) });

// 로그인할 때마다 이 계정의 목록을 새로 읽는다. book: 서버에 무엇을 보냈는지 적는 곳
function open(userId) {
  const key = moveOldShows(storage, userId);
  const book = syncBook(storage, syncKey(userId));
  const loaded = loadShows(storage, Date.now(), key);
  for (const { id, updatedAt } of loaded.shows) {
    const note = (state) => noteOpened(state, id, updatedAt);
    const state = book.read();
    if (note(state) !== state) book.change(id, note);
  }
  return { key, book, ...fill(loaded) };
}

// 공연 목록을 갖고 있는 곳
export function useShows(userId) {
  const [first] = useState(() => open(userId));
  const { key, book } = first;
  const [shows, setShows] = useState(first.shows);
  const [problem, setProblem] = useState(first.problem); // 앱을 열 때 생긴 문제
  const [unsaved, setUnsaved] = useState([]); // 저장하지 못한 공연의 id. 그 공연을 저장할 때만 빠진다
  const [versions, setVersions] = useState({}); // { 공연 id: 다른 탭이 고쳤거나 서버에서 받아서 새로 연 횟수 }
  const [removed, setRemoved] = useState([]); // 지운 공연들. 되살리기에 쓴다

  // 다른 탭이 저장했거나 서버에서 받았을 때 목록을 다시 읽는다
  const latest = useRef(null);
  latest.current = { shows, unsaved };
  // receivedId: 방금 서버의 것으로 바꾼 공연. 전에 저장하지 못했던 것이라도 이제는 저장소의 것이 맞다
  function reload(receivedId) {
    const stored = fill(peekShows(storage, key));
    if (!stored.ok) return;
    if (latest.current.unsaved.includes(receivedId)) {
      latest.current.unsaved = latest.current.unsaved.filter((id) => id !== receivedId);
      setUnsaved((ids) => ids.filter((id) => id !== receivedId));
    }
    // 이 앱이 못 읽는 공연도 저장하지 못한 공연처럼 이 탭의 것을 그대로 둔다
    const { shows: merged, changed } = mergeShows(latest.current.shows, stored.shows, [...latest.current.unsaved, ...stored.unread]);
    setShows(merged);
    setRemoved((list) => stillRemoved(list, merged));
    retry(merged, latest.current.unsaved);
    setVersions((old) => ({ ...old, ...Object.fromEntries(changed.map((id) => [id, (old[id] ?? 0) + 1])) }));
  }
  useEffect(() => {
    const onStorage = (e) => (e.key === null || e.key === key) && reload();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // 자리가 났을 수 있으니, 저장하지 못한 공연을 다시 저장해 본다
  function retry(list, ids) {
    if (ids.length > 0) setUnsaved(saveAgain(storage, list, ids, key));
  }

  function report(id, ok) {
    setUnsaved((ids) => (ok ? ids.filter((other) => other !== id) : [...new Set([...ids, id])]));
    if (ok) setProblem((old) => (old === "unavailable" ? null : old));
  }

  // 저장에 실패해도 화면에는 남겨서 계속 쓸 수 있게 한다
  function save(show) {
    const before = latest.current.shows.find((s) => s.id === show.id)?.updatedAt; // 이 탭이 보고 있던 것
    const now = Math.max(Date.now(), (before ?? 0) + 1); // 시계가 뒤로 가도 고친 것이 늘 더 새것이게
    book.change(show.id, (state) => noteSaved(state, show.id, before)); // 먼저 적는다. 저장하자마자 꺼져도 다음에 열 때 보낸다
    report(show.id, saveShow(storage, show, now, key));
    const saved = { ...show, updatedAt: now };
    setShows((list) => (list.some((s) => s.id === show.id) ? list.map((s) => (s.id === show.id ? saved : s)) : [...list, saved]));
  }

  function remove(show) {
    const ok = removeShow(storage, show.id, key);
    if (ok) book.change(show.id, (state) => noteRemoved(state, show.id)); // 못 지웠으면 다시 열 때 나타나므로 서버에서도 지우지 않는다
    const left = shows.filter((s) => s.id !== show.id);
    report(show.id, ok);
    if (ok) retry(left, unsaved.filter((id) => id !== show.id));
    setShows(left);
    setRemoved((list) => [...list, show]);
  }

  function restore(show) {
    save(show);
    setRemoved((list) => list.filter((s) => s.id !== show.id));
  }

  return {
    key, book, reload, shows, versions, save, remove, removed, restore,
    saveRest: () => retry(latest.current.shows, latest.current.unsaved),
    forgetRemoved: () => setRemoved([]),
    problem: unsaved.length > 0 ? "unavailable" : problem,
    isUnsaved: (id) => unsaved.includes(id),
    unsavedTitles: shows.filter((s) => unsaved.includes(s.id)).map((s) => s.title),
    closeProblem: () => setProblem(null),
  };
}
