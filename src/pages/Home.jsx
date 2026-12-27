import { useState } from "react";
import ShowInfo from "./ShowInfo.jsx";
import ThemeButton from "../common/ThemeButton.jsx";
import TitleInput from "../common/TitleInput.jsx";
import { fileNameOf, readShowFile, showFileText } from "../model/showFile.js";
import { songsOf } from "../model/songs.js";

const BIGGEST = 20_000_000; // 바이트. 공연 파일은 커도 몇 MB라서, 음악이나 영상을 잘못 골랐을 때 읽지 않는다

// 공연을 파일로 내려받는다
function download(show) {
  const url = URL.createObjectURL(new Blob([showFileText(show)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileNameOf(show);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // 바로 없애면 내려받기가 끊길 수 있다
}

const editedAt = (time) =>
  new Date(time).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function Home({ shows, removed, onCreate, onImport, onOpen, onRename, onRemove, onRestore }) {
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [message, setMessage] = useState("");
  const latestFirst = [...shows].sort((a, b) => b.updatedAt - a.updatedAt);

  async function importFile(e) {
    const file = e.target.files[0];
    e.target.value = ""; // 같은 파일을 다시 골라도 알아채게
    if (!file) return;
    const text = file.size > BIGGEST ? "" : await file.text().catch(() => "");
    const show = readShowFile(text, crypto.randomUUID(), shows.map((s) => s.title));
    if (!show) return setMessage("블로킹 노트에서 내보낸 공연 파일이 아니에요. ‘블로킹.json’으로 끝나는 파일을 골라 주세요");
    onImport(show);
    const hasMusic = show.acts.some((act) => songsOf(act.items).length > 0);
    setMessage(`‘${show.title}’ 공연을 불러왔어요.${hasMusic ? " 음악 소리는 파일에 없어서, 이 브라우저에 없는 음악은 공연을 열고 음악 막대를 눌러 같은 음원을 골라 주세요" : ""}`);
  }

  return (
    <main className="home">
      <header><h1>내 공연</h1><ThemeButton /></header>
      <div className="starts">
        <button className="main" onClick={() => setCreating(true)}>+ 새 공연</button>
        <label className="file-button" title="내보낸 공연 파일을 열어요. 원래 있던 공연은 그대로예요">
          불러오기
          <input type="file" accept=".json,application/json" onChange={importFile} />
        </label>
      </div>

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
              <button title="파일로 내려받아 다른 사람에게 보내거나 따로 보관해요. 음악 소리는 들어 있지 않아요" onClick={() => { download(show); setMessage(`‘${show.title}’ 공연을 파일로 내보냈어요. 음악 소리는 들어 있지 않아요`); }}>내보내기</button>
              <button onClick={() => onRemove(show)}>지우기</button>
            </div>
          </li>
        ))}
      </ul>

      <div className="home-notice" aria-live="polite">
        {message && <p>{message}</p>}
        {removed.map((show) => (
          <p key={show.id}>‘{show.title}’ 공연을 지웠어요. <button onClick={() => onRestore(show)}>되살리기</button></p>
        ))}
        {removed.length === 0 && shows.length === 0 && <p>아직 공연이 없어요. ‘+ 새 공연’을 눌러 첫 공연을 만들어 보세요.</p>}
      </div>

      {creating && <ShowInfo show={null} onSave={onCreate} onClose={() => setCreating(false)} />}
    </main>
  );
}
