import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import ButtonTip from "./common/ButtonTip.jsx";
import ErrorBoundary from "./common/ErrorBoundary.jsx";
import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import ShowPage from "./pages/ShowPage.jsx";
import Theater from "./pages/Theater.jsx";
import { createShow } from "./model/show/show.js";
import { useMusicUpload } from "./music/useMusicUpload.js";
import { copyView } from "./pages/useEditor.js";
import { useShows } from "./pages/useShows.js";
import { useSync } from "./pages/useSync.js";
import { useUser } from "./pages/useUser.js";

const WARNINGS = {
  broken: "읽을 수 없는 기록을 목록에서 제외함. 원본은 따로 보관됨",
  unavailable: "저장할 수 없음. 창을 닫으면 작성한 내용이 사라짐",
};

// 적던 칸에서 나온 것으로 하여, 아직 저장하지 않은 글을 저장한다. 창을 닫거나 뒤로 가면 칸을 떠났다는 알림이 오지 않는다
// flushSync: 화면이 사라지기 전에 저장까지 끝낸다
const finishTyping = () => flushSync(() => document.activeElement?.blur());

// 적던 칸을 떠났다가 커서까지 제자리로 돌아온다. 안 그러면 이어서 치는 글자가 단축키(S, Delete)로 들어간다
function keepCursor(leave) {
  const field = document.activeElement;
  const { parentElement: parent, selectionStart, selectionEnd } = field;
  const place = [...(parent?.children ?? [])].indexOf(field);
  field.dataset.keep = ""; // 떠나면 사라지는 칸(음악 구간 이름)이 저장만 하고 남아 있게
  leave();
  delete field.dataset.keep;
  const now = field.isConnected ? field : parent?.children[place]; // 제목 칸은 저장하면 새 칸으로 바뀐다
  if (now?.tagName !== field.tagName) return;
  now.focus();
  if (selectionStart != null) now.setSelectionRange(selectionStart, selectionEnd);
}

// 주소 뒤의 "#공연id". 새로고침과 뒤로 가기가 저절로 된다
function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => {
      finishTyping();
      setHash(location.hash);
    };
    window.addEventListener("hashchange", update);
    window.addEventListener("pagehide", finishTyping);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("pagehide", finishTyping);
    };
  }, []);
  return hash.slice(1);
}

export default function App() {
  const { user, state, signedIn, askAgain, leave } = useUser();
  const [opening, setOpening] = useState(false); // 방금 로그인해서 막이 열리는 중
  if (state === "checking") return null;

  function enter(user) {
    setOpening(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    signedIn(user);
  }

  return (
    <>
      {/* key가 바뀌면 처음부터 다시 연다. 다른 계정에 앞 사람의 화면이 남지 않게 */}
      {user && <Shows key={user.id} user={user} onExpired={askAgain} onLogout={leave} />}
      {(!user || opening) && (
        <Theater opening={Boolean(user)} onOpened={() => setOpening(false)}><Login onSignedIn={enter} /></Theater>
      )}
      <ButtonTip />
    </>
  );
}

const LAST_SEND = 3_000; // 밀리초. 로그아웃하기 전에 못 보낸 것을 보내며 기다리는 시간

function Shows({ user, onExpired, onLogout }) {
  const { key, book, reload, shows, versions, problem, isUnsaved, unsavedTitles, closeProblem, save, saveRest, remove, removed, restore, forgetRemoved } = useShows(user.id);
  const openId = useHash();
  const drafts = useRef({}); // 공연마다 적다 만 글 { line, script: ref }. 서버의 것을 받아 화면이 새로 열려도 남는다
  function expire() {
    finishTyping(); // 로그인 화면으로 바뀌면 적던 글이 사라진다
    return onExpired();
  }
  const { sendNow, sendAgain, saveStatus, notices, listState } = useSync({
    userId: user.id, key, book, shows, openId, reload,
    beforeReplace: (id) => id === openId && finishTyping(), // 열어 둔 공연을 새로 열면 적던 글이 사라진다
    onCopied: (id, copyId) => { // 고치던 것을 계속 고치게 새 공연으로 옮겨 간다
      if (id !== openId) return;
      copyView(id, copyId);
      drafts.current[copyId] = drafts.current[id];
      delete drafts.current[id];
      location.replace(`#${copyId}`);
    },
    onExpired: expire,
  });
  const { musicOf, sendMusic } = useMusicUpload({ userId: user.id, shows, onExpired: expire });
  const show = shows.find((s) => s.id === openId); // 없는 주소면 undefined → 목록을 보여 준다

  useEffect(() => {
    document.title = show ? show.title : "블로킹 노트";
    return () => { document.title = "블로킹 노트"; };
  }, [show?.title]);

  // 저장 버튼과 ⌘S. 적던 글까지 저장해서 보낸다
  function saveNow() {
    saveRest(); // 먼저 한다. 나중에 하면 방금 적은 글을 옛 내용으로 볼 수 있다
    keepCursor(finishTyping);
    sendAgain(); // 서버에 더 새 내용이 있으면 받기도 한다
    sendMusic();
  }

  async function logout() {
    await Promise.race([sendNow().catch(() => {}), new Promise((resolve) => setTimeout(resolve, LAST_SEND))]);
    await onLogout();
  }

  function create(info) {
    openNew(createShow({ id: crypto.randomUUID(), actId: crypto.randomUUID(), ...info }));
  }

  function openNew(show) {
    save(show);
    forgetRemoved();
    location.hash = show.id;
  }

  return (
    <>
      {problem && (
        <p className="warning" role="alert">
          {WARNINGS[problem]}{unsavedTitles.length > 0 && ` (저장하지 못한 공연: ${unsavedTitles.join(", ")})`}
          {problem === "broken" && <> <button onClick={closeProblem}>닫기</button></>}
        </p>
      )}
      {show ? (
        // key가 바뀌면 새로 연다. 다른 탭에서 이 공연을 고쳤을 때, 옛 내용으로 덮어쓰지 않게
        <ErrorBoundary
          key={`${show.id}-${versions[show.id] ?? 0}`}
          fallback={<p className="warning" role="alert">이 공연을 여는 중 문제가 생김. 기록은 그대로 있음 <button onClick={() => { location.hash = ""; }}>공연 목록</button></p>}
        >
          <ShowPage userId={user.id} show={show} draft={(drafts.current[show.id] ??= { line: "", script: { current: null } })} shows={shows} saved={{ ...saveStatus(show, isUnsaved(show.id)), music: musicOf(show) }} onSave={save} onSaveNow={saveNow} onOpenNew={openNew} onLeave={() => { location.hash = ""; }} />
        </ErrorBoundary>
      ) : (
        <Home
          user={user}
          onLogout={logout}
          notices={notices}
          listState={listState}
          shows={shows}
          removed={removed}
          onCreate={create}
          onImport={save}
          onOpen={(s) => { location.hash = s.id; }}
          onRename={(s, title) => save({ ...s, title })}
          onRemove={remove}
          onRestore={restore}
        />
      )}
    </>
  );
}
