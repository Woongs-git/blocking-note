import { useEffect, useRef, useState } from "react";
import { Offline, ServerError, api } from "../common/api.js";
import { LARGEST_SONG, filesIn, isListOld, musicState, toUpload } from "../model/music/upload.js";
import { musicIds, readMusic } from "./musicStore.js";

const QUIET = 2_000; // 밀리초. 손을 멈추고 이만큼 지나면 올릴 것이 있는지 본다
const AGAIN = 30_000;
const REFUSED = { 413: "big", 403: "full" };

// 내 공연이 쓰는 음악을 저절로 서버에 올린다. 공연 저장(useSync)과 따로여서, 음악이 커도 공연은 먼저 저장된다
export function useMusicUpload({ userId, shows, onExpired }) {
  const latest = useRef(null);
  latest.current = { shows, onExpired };
  const work = useRef({ running: null, again: false, stopped: false, there: null, refused: {} }).current;
  const [view, setView] = useState({ seen: [], here: [], there: null, refused: {}, trouble: null });

  async function isAllowed({ status }) {
    if (status !== 401) return true;
    if (!work.stopped) await latest.current.onExpired();
    return false;
  }

  async function run() {
    let seen = [];
    let here = [];
    let trouble = null;
    const show = () => setView({ seen, here, there: work.there, refused: { ...work.refused }, trouble });
    const left = () => toUpload(latest.current.shows, here, work.there ?? []).filter((id) => !work.refused[id]);
    try {
      do {
        work.again = false;
        seen = latest.current.shows.flatMap(filesIn);
        here = await musicIds();
        if (isListOld(latest.current.shows, work.there, work.refused)) {
          const list = await api.listMusic(userId);
          if (!(await isAllowed(list))) return;
          if (list.status !== 200) throw new ServerError();
          work.there = list.data;
        }
        show();
        for (const id of left()) {
          if (work.stopped) return;
          try {
            const file = await readMusic(id);
            // 너무 크면 보내 보지 않는다. 서버가 중간에 끊으면 인터넷이 끊긴 것과 구분되지 않는다
            const answer = file.size > LARGEST_SONG ? { status: 413 } : await api.putMusic(userId, id, file);
            if (!(await isAllowed(answer))) return;
            if (answer.status === 200) work.there = [...work.there, id];
            else work.refused[id] = REFUSED[answer.status] ?? "rejected";
          } catch (error) {
            if (error instanceof Offline) throw error;
            trouble = "server"; // 이 음악만의 문제일 수 있으니 다음 것도 올려 본다
          }
          show();
        }
      } while (work.again && !work.stopped);
    } catch (error) {
      trouble = error instanceof Offline ? "offline" : "server";
      show();
    }
  }

  // 같은 계정의 탭이 여러 개면 한 탭만 올린다
  function sendNow() {
    if (work.running) {
      work.again = true;
      return;
    }
    work.running = navigator.locks
      .request(`blocking-note-music-${userId}`, { ifAvailable: true }, (lock) => (lock ? run() : undefined))
      .finally(() => { work.running = null; });
  }

  // 저장을 직접 눌렀을 때. 서버가 거절했던 음악도 다시 올려 본다
  function sendMusic() {
    work.refused = {};
    work.there = null;
    sendNow();
  }

  useEffect(() => {
    work.stopped = false;
    const timer = setInterval(sendNow, AGAIN);
    window.addEventListener("online", sendNow);
    return () => {
      work.stopped = true;
      clearInterval(timer);
      window.removeEventListener("online", sendNow);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(sendNow, QUIET);
    return () => clearTimeout(timer);
  }, [shows]);

  return { musicOf: (show) => musicState(show, view), sendMusic };
}
