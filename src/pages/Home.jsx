import { useState } from "react";
import ShowInfo from "./ShowInfo.jsx";
import ThemeButton from "../common/ThemeButton.jsx";
import TitleInput from "../common/TitleInput.jsx";

const editedAt = (time) =>
  new Date(time).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function Home({ shows, removed, onCreate, onOpen, onRename, onRemove, onRestore }) {
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const latestFirst = [...shows].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <main className="home">
      <header><h1>내 공연</h1><ThemeButton /></header>
      <button className="main" onClick={() => setCreating(true)}>+ 새 공연</button>

      <ul className="cards">
        {latestFirst.map((show) => (
          <li key={show.id} className="card">
            {renamingId === show.id ? (
              <TitleInput title={show.title} autoFocus onSave={(title) => onRename(show, title)} onDone={() => setRenamingId(null)} />
            ) : (
              <button className="open" onClick={() => onOpen(show)}>
                <b>{show.title}</b>
                {show.staff.length > 0 && <small>{show.staff.slice(0, 2).map((s) => `${s.role} ${s.name}`.trim()).join(", ")}</small>}
                <small>무대 {show.stage.width}×{show.stage.depth}m · 배역 {show.people.length}명 · {show.acts.length}장</small>
                <small>{editedAt(show.updatedAt)}에 고침</small>
              </button>
            )}
            <div className="tools">
              <button onClick={() => setRenamingId(show.id)}>이름 바꾸기</button>
              <button onClick={() => onRemove(show)}>지우기</button>
            </div>
          </li>
        ))}
      </ul>

      <div className="home-notice" aria-live="polite">
        {removed.map((show) => (
          <p key={show.id}>‘{show.title}’ 공연을 지웠어요. <button onClick={() => onRestore(show)}>되살리기</button></p>
        ))}
        {removed.length === 0 && shows.length === 0 && <p>아직 공연이 없어요. ‘+ 새 공연’을 눌러 첫 공연을 만들어 보세요.</p>}
      </div>

      {creating && <ShowInfo show={null} onSave={onCreate} onClose={() => setCreating(false)} />}
    </main>
  );
}
