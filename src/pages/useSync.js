import { useEffect, useRef, useState } from "react";
import { Offline, ServerError, api } from "../common/api.js";
import { storage } from "../common/browserStorage.js";
import { syncKey } from "../model/show/account.js";
import { canReceive } from "../model/show/showFile.js";
import { isReadable, peekShows, removeShow, saveShow } from "../model/show/storage.js";
import { isOutdated, noteAnswer, noteDropped, noteRebased, noteReceived, noteSending, saveState, settle, toReceive, toSend } from "../model/show/sync.js";

const QUIET = 2_000; // 손을 멈추고 이만큼 지나면 보낸다 (밀리초)
const AGAIN = 30_000; // 못 보낸 것을 다시 보내 보는 간격
const PATIENCE = 5_000; // 이보다 짧게 끊긴 것은 알리지 않는다

const TROUBLE = {
  offline: "인터넷 끊김. 이 컴퓨터에 저장함",
  server: "서버 오류. 이 컴퓨터에 저장함",
};
const REFUSED = {
  big: "너무 커서 서버에 올리지 못함",
  many: "공연이 너무 많아 서버에 올리지 못함",
  rejected: "서버가 받지 않는 공연. 이 컴퓨터에만 있음",
  noRoom: "다른 컴퓨터에서도 고쳤는데, 브라우저에 자리가 없어서 둘로 나누지 못함. 이 컴퓨터의 것을 그대로 둠",
  unreadable: "서버에 이 창이 읽을 수 없는 새 내용이 있음. 새로고침 필요",
  stale: "다른 창이 새 버전으로 저장함. 새로고침 필요",
};
const BLOCKED = {
  unreadable: "이 창이 읽을 수 없는 공연이 서버에 있음. 새로고침 필요",
  full: "브라우저에 자리가 없어서 서버의 공연을 모두 받지 못함",
};

// 고친 공연을 저절로 서버에 보내고, 서버의 더 새로운 공연을 받는다. 늘 보내기가 먼저다
// key: 이 계정의 목록 이름, book: 서버와 어디까지 맞췄는지 적는 곳, openId: 열어 둔 공연
// reload(id): 서버의 것으로 바꾼 뒤 저장소를 다시 읽는다, beforeReplace(id): 받은 것으로 바꾸기 직전에 부른다
// onCopied(id, copyId): 엇갈려서 내 것을 새 공연으로 옮겼을 때 부른다
export function useSync({ userId, key, book, shows, openId, reload, beforeReplace, onCopied, onExpired }) {
  const latest = useRef(null);
  latest.current = { shows, reload, beforeReplace, onCopied, onExpired };
  const work = useRef({ running: null, again: false, receive: false, stopped: false, expired: false, refused: {}, blocked: null, news: [] }).current;
  const [trouble, setTrouble] = useState(null);
  const [isLate, setIsLate] = useState(false);
  const [refused, setRefused] = useState({}); // { 공연 id: { at: 거절당한 내용의 updatedAt, why } }
  const [blocked, setBlocked] = useState(null); // 받지 못한 까닭
  const [news, setNews] = useState([]); // 다른 컴퓨터 때문에 목록이 달라진 까닭
  const [, redraw] = useState(null);
  const [received, setReceived] = useState(false); // 서버의 목록을 한 번이라도 받았는지

  // 다른 탭이 방금 저장한 것이 이 탭의 목록에 아직 없을 수 있다. 둘 중 새로운 것을 고른다
  function newest(id) {
    const mine = latest.current.shows.find((s) => s.id === id);
    const stored = peekShows(storage, key).shows.find((s) => s.id === id);
    return !mine || stored?.updatedAt > mine.updatedAt ? stored : mine;
  }

  // 방금 저장한 공연은 화면의 목록에 아직 없을 수 있어서 저장소도 본다
  const waiting = () => toSend(book.read(), [...new Set([...latest.current.shows, ...peekShows(storage, key).shows].map((s) => s.id))]);

  // 이 탭의 목록에 아직 없는 것(다른 탭이 방금 저장한 것)과, 못 읽는 것도 있는 것이다
  function idsHere() {
    const { shows: stored, unread } = peekShows(storage, key);
    return [...latest.current.shows, ...stored].map((s) => s.id).concat(unread);
  }

  async function isAllowed({ status }) {
    if (status !== 401) return true;
    if (!work.stopped) await latest.current.onExpired();
    work.expired = true;
    return false;
  }

  async function sendOne(id) {
    const next = waiting().find((w) => w.id === id); // 앞의 것을 보내는 사이에 달라졌을 수 있다
    const show = next?.kind === "put" ? newest(id) : undefined;
    if (!next || (next.kind === "put" && !show)) return;

    const at = show?.updatedAt ?? "removed";
    if (show && isOutdated(book.read(), id, at)) return; // 새것을 든 탭이 보낸다
    const refuse = (why) => { work.refused[id] = { at, why }; };
    const { newer, unread } = peekShows(storage, key);
    if (newer || unread.includes(id)) return refuse("stale"); // 새 버전의 앱이 저장한 것을 옛 모양으로 덮지 않는다
    if (work.refused[id]?.at === at && work.refused[id].why !== "stale") return; // 고칠 때까지 다시 보내지 않는다
    if (show && !isReadable(show)) return refuse("rejected");

    if (show) book.change(id, (state) => noteSending(state, id, at));
    const answer = show ? await api.putShow(userId, id, show, next.base) : await api.deleteShow(userId, id, next.base);
    if (!(await isAllowed(answer))) return;
    let why;
    book.change(id, (state) => {
      const noted = noteAnswer(state, next, answer, state[id].removed ? undefined : newest(id)?.updatedAt);
      why = noted.refused;
      return noted.state;
    });
    if (why === "conflict") return settleConflict(id, answer.data);
    if (why) return refuse(why);
    delete work.refused[id];
    if (answer.status === 409) work.again = true; // 번호를 맞췄으니 이어서 보낸다
  }

  // 서버의 것을 이 컴퓨터에 적는다. show가 null이면 뺀다. 적지 못하면 아무것도 바꾸지 않고 false
  // 공연을 먼저, 번호를 나중에 적는다. 거꾸로 하다 꺼지면 옛 내용에 새 번호가 붙어서 서버의 것을 덮게 된다
  function store(id, revision, show) {
    const ok = show ? saveShow(storage, show, show.updatedAt, key) : removeShow(storage, id, key);
    if (!ok) return false;
    book.change(id, (state) => (show ? noteReceived : noteDropped)(state, id, revision));
    delete work.refused[id];
    latest.current.reload(id);
    return true;
  }

  // 다른 컴퓨터에서도 고쳤다. 내 것을 새 공연으로 먼저 남기고, 남긴 다음에만 원래 자리를 서버의 것으로 바꾼다
  function settleConflict(id, server) {
    latest.current.beforeReplace(id); // 적던 글까지 내 것에 넣는다
    if (work.stopped) return;
    const mine = book.read()[id].removed ? undefined : newest(id);
    const refuse = (why) => { work.refused[id] = { at: mine?.updatedAt ?? "removed", why }; };
    const { do: what, copy, original } = settle({ mine, server, id: crypto.randomUUID(), titles: latest.current.shows.map((s) => s.title) });
    if (what === "wait") return refuse("unreadable");
    if (what === "resend") {
      book.change(id, (state) => noteRebased(state, id, server.revision));
      work.again = true;
      return;
    }
    if (copy && !saveShow(storage, copy, copy.updatedAt, key)) return refuse("noRoom");
    if (!store(id, server.revision, original)) {
      if (copy) removeShow(storage, copy.id, key); // 원래 자리를 못 바꿨으면, 다음에 또 나누어 여러 개가 되지 않게 되돌린다
      return refuse("noRoom");
    }
    if (!copy) return work.news.push(`‘${original.title}’ 다른 컴퓨터에서 고쳐서 지우지 않음`);
    work.news.push(`‘${original.title}’ 다른 컴퓨터에서도 고침. 여기서 고친 것은 ‘${copy.title}’에 있음`);
    latest.current.onCopied(id, copy.id);
    work.again = true; // 새 공연도 올린다
  }

  // 못 한 까닭("offline", "server")을 돌려준다. 잘 됐으면 null
  async function attempt(job) {
    try {
      await job();
      return null;
    } catch (error) {
      if (error instanceof Offline) return "offline";
      if (error instanceof ServerError) return "server";
      throw error;
    }
  }

  async function sendAll() {
    let failed = null;
    for (const { id } of waiting()) {
      if (work.stopped || work.expired) break;
      failed = (await attempt(() => sendOne(id))) ?? failed;
      if (failed === "offline") break; // "server"는 이 공연만의 문제일 수 있으니 다음 것도 보내 본다
    }
    return failed;
  }

  async function receiveAll() {
    work.blocked = null;
    const list = await api.listShows(userId);
    if (!(await isAllowed(list))) return;
    const { get, drop } = toReceive(book.read(), list.data, idsHere());
    for (const id of drop) replace(id, { ...list.data.find((s) => s.id === id), show: null });
    let broken = null; // 서버 오류가 난 공연이 있어도 나머지는 받는다
    for (const id of get) {
      if (work.stopped) return;
      try {
        const answer = await api.getShow(userId, id);
        if (!(await isAllowed(answer))) return;
        if (answer.status === 200) replace(id, answer.data);
      } catch (error) {
        if (!(error instanceof ServerError)) throw error;
        broken = error;
      }
    }
    if (broken) throw broken; // 30초 뒤에 다시 받게
    setReceived(true);
  }

  // 이 컴퓨터의 공연을 서버의 것으로 바꾼다. 서버에서 지웠으면 뺀다
  function replace(id, { revision, deleted, show }) {
    if (work.stopped) return;
    if (peekShows(storage, key).newer || (!deleted && !canReceive(show, id))) {
      work.blocked = "unreadable";
      return;
    }
    latest.current.beforeReplace(id);
    // 받는 사이에 고쳤을 수 있다. 그러면 바꾸지 않고 내 것을 먼저 보낸다
    if (waiting().some((w) => w.id === id)) {
      work.again = true;
      return;
    }
    const title = newest(id)?.title;
    if (!store(id, revision, deleted ? null : show)) work.blocked = "full";
    else if (deleted && title !== undefined) work.news.push(`‘${title}’ 다른 컴퓨터에서 삭제함`);
  }

  async function run() {
    let failed;
    work.expired = false;
    do {
      work.again = false;
      failed = await sendAll();
      if (work.receive && failed !== "offline" && !work.stopped && !work.expired) {
        work.receive = false; // 받는 사이에 또 받으라고 하면 다시 켜진다
        const problem = await attempt(receiveAll);
        if (problem) work.receive = true;
        failed = problem ?? failed;
      }
    } while (work.again && failed === null && !work.stopped && !work.expired);
    if (work.expired) return;
    setTrouble(failed);
    setRefused({ ...work.refused });
    setBlocked(work.blocked);
    setNews([...work.news]);
  }

  // 이미 보내는 중이면 끝난 뒤 한 번 더 보낸다. 같은 계정의 탭이 여러 개면 한 탭만 보낸다
  function sendNow() {
    if (work.running) {
      work.again = true;
      return work.running;
    }
    work.running = navigator.locks
      .request(`blocking-note-sync-${userId}`, { ifAvailable: true }, (lock) => (lock ? run() : undefined))
      .finally(() => { work.running = null; });
    return work.running;
  }

  // 받지 못하면 work.receive가 남아 있어서, 30초마다 보낼 때 함께 다시 받는다
  function sendAndReceive() {
    work.receive = true;
    return sendNow();
  }

  // 저장을 직접 눌렀을 때. 서버가 거절했던 공연도 다시 보내 본다
  function sendAgain() {
    work.refused = {};
    return sendAndReceive();
  }

  useEffect(() => {
    work.stopped = false;
    const onLook = () => (document.visibilityState === "hidden" ? sendNow() : sendAndReceive());
    const timer = setInterval(sendNow, AGAIN);
    window.addEventListener("online", sendAndReceive);
    window.addEventListener("focus", sendAndReceive); // 창 두 개를 나란히 두면 오가도 visibilitychange가 오지 않는다
    document.addEventListener("visibilitychange", onLook);
    return () => {
      work.stopped = true;
      clearInterval(timer);
      window.removeEventListener("online", sendAndReceive);
      window.removeEventListener("focus", sendAndReceive);
      document.removeEventListener("visibilitychange", onLook);
    };
  }, []);

  // 다른 탭이 대신 보내면 book만 바뀌므로, 저장 버튼의 글을 다시 정하게 한다
  useEffect(() => {
    const onStorage = (e) => e.key === syncKey(userId) && redraw(e.newValue);
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // 앱을 열 때와 목록으로 돌아올 때. 목록에서 공연을 열면 소식은 다 본 것으로 친다
  const lastOpenId = useRef(openId);
  useEffect(() => {
    if (openId && !lastOpenId.current) {
      work.news = [];
      setNews([]);
    }
    lastOpenId.current = openId;
    if (!openId || !received) sendAndReceive();
  }, [openId]);

  useEffect(() => {
    const timer = setTimeout(sendNow, QUIET);
    return () => clearTimeout(timer);
  }, [shows]);

  useEffect(() => {
    if (!trouble) return;
    const timer = setTimeout(() => setIsLate(true), PATIENCE);
    return () => {
      clearTimeout(timer);
      setIsLate(false);
    };
  }, [trouble]);

  // 공연 화면의 저장 버튼에 보일 것. unsaved: 브라우저에도 적지 못했는지
  function saveStatus({ id, updatedAt }, unsaved) {
    const why = refused[id]?.at === updatedAt ? refused[id].why : null;
    const notes = book.read();
    const state = saveState({ unsaved, unsent: toSend(notes, [id]).some((w) => w.id === id), stuck: Boolean(trouble || why), behind: notes[id]?.revision === 0 });
    const reason = { local: REFUSED[why] ?? TROUBLE[trouble], behind: BLOCKED[blocked] ?? "서버에 더 새 내용이 있음" }[state];
    return { state, reason };
  }

  return {
    sendNow,
    sendAgain,
    saveStatus,
    listState: received ? "ready" : trouble ? "failed" : "loading",
    notices: [
      ...(trouble && isLate ? [TROUBLE[trouble]] : []),
      ...news,
      ...(blocked ? [BLOCKED[blocked]] : []),
      ...shows.filter((s) => refused[s.id]?.at === s.updatedAt).map((s) => `‘${s.title}’ ${REFUSED[refused[s.id].why]}`),
    ],
  };
}
