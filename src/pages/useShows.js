import { useEffect, useRef, useState } from "react";
import { storage } from "../common/browserStorage.js";
import { fillKinds } from "../model/notes.js";
import { fillSongs } from "../model/songs.js";
import { mergeShows } from "../model/shows.js";
import { KEY, loadShows, removeShow, saveShow } from "../model/storage.js";

// 전에 적은 공연은 지문과 음향·조명이 나뉘어 있지 않아서, 읽을 때 나눈다
function load() {
  const { shows, problem } = loadShows(storage, Date.now());
  return { shows: shows.map(fillKinds).map(fillSongs), problem };
}
const first = load(); // 앱을 열 때 한 번 읽는다

// 공연 목록을 갖고 있는 곳
export function useShows() {
  const [shows, setShows] = useState(first.shows);
  const [problem, setProblem] = useState(first.problem); // 앱을 열 때 생긴 문제
  const [unsaved, setUnsaved] = useState([]); // 저장하지 못한 공연의 id. 그 공연을 저장할 때만 빠진다
  const [versions, setVersions] = useState({}); // { 공연 id: 다른 탭이 고쳐서 새로 연 횟수 }
  const [removed, setRemoved] = useState([]); // 지운 공연들. 되살리기에 쓴다

  // 다른 탭에서 저장하면 목록을 다시 읽는다
  const latest = useRef(null);
  latest.current = { shows, unsaved };
  useEffect(() => {
    function reload(e) {
      if (e.key !== null && e.key !== KEY) return;
      const stored = load();
      if (stored.problem !== null) return;
      const { shows: merged, changed } = mergeShows(latest.current.shows, stored.shows, latest.current.unsaved);
      setShows(merged);
      setVersions((old) => ({ ...old, ...Object.fromEntries(changed.map((id) => [id, (old[id] ?? 0) + 1])) }));
    }
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  function report(id, ok) {
    setUnsaved((ids) => (ok ? ids.filter((other) => other !== id) : [...new Set([...ids, id])]));
    if (ok) setProblem((old) => (old === "unavailable" ? null : old));
  }

  // 저장에 실패해도 화면에는 남겨서 계속 쓸 수 있게 한다
  function save(show) {
    const now = Date.now();
    report(show.id, saveShow(storage, show, now));
    const saved = { ...show, updatedAt: now };
    setShows((list) => (list.some((s) => s.id === show.id) ? list.map((s) => (s.id === show.id ? saved : s)) : [...list, saved]));
  }

  function remove(show) {
    report(show.id, removeShow(storage, show.id));
    setShows((list) => list.filter((s) => s.id !== show.id));
    setRemoved((list) => [...list, show]);
  }

  function restore(show) {
    save(show);
    setRemoved((list) => list.filter((s) => s.id !== show.id));
  }

  return {
    shows, versions, save, remove, removed, restore,
    forgetRemoved: () => setRemoved([]),
    problem: unsaved.length > 0 ? "unavailable" : problem,
    unsavedTitles: shows.filter((s) => unsaved.includes(s.id)).map((s) => s.title),
    closeProblem: () => setProblem(null),
  };
}
