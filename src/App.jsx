import { useEffect, useState } from "react";
import Home from "./pages/Home.jsx";
import ShowPage from "./pages/ShowPage.jsx";
import { createShow } from "./model/show.js";
import { useShows } from "./pages/useShows.js";

const WARNINGS = {
  broken: "읽지 못한 기록이 있어서 목록에서 뺐어요. 원본은 지우지 않고 따로 남겨 두었어요.",
  unavailable: "지금은 저장할 수 없어요. 창을 닫으면 적은 내용이 사라져요.",
};

// 주소 뒤의 "#공연id". 새로고침과 뒤로 가기가 저절로 된다
function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return hash.slice(1);
}

export default function App() {
  const { shows, versions, problem, unsavedTitles, closeProblem, save, remove, removed, restore, forgetRemoved } = useShows();
  const openId = useHash();
  const show = shows.find((s) => s.id === openId); // 없는 주소면 undefined → 목록을 보여 준다

  useEffect(() => {
    document.title = show ? show.title : "블로킹 노트";
  }, [show?.title]);

  function create(info) {
    const id = crypto.randomUUID();
    save(createShow({ id, actId: crypto.randomUUID(), ...info }));
    forgetRemoved();
    location.hash = id;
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
        <ShowPage key={`${show.id}-${versions[show.id] ?? 0}`} show={show} onSave={save} onLeave={() => { location.hash = ""; }} />
      ) : (
        <Home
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
