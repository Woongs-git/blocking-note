import { useState } from "react";
import HomeStage from "./HomeStage.jsx";
import ShowInfo from "./ShowInfo.jsx";
import IconButton from "../common/IconButton.jsx";
import Logo from "../common/Logo.jsx";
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

const editedAt = (time) => new Date(time).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });

// 공연에 마우스를 올리면 나오는 설명
const detailOf = ({ stage, staff, updatedAt }) =>
  [...staff.map((s) => `${s.role} ${s.name}`.trim()), `무대 ${stage.width}×${stage.depth}m`, `${editedAt(updatedAt)}에 고침`].join("\n");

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
      <section className="home-side">
        <header><Logo /><ThemeButton /></header>
        <h1>블로킹 노트</h1>
        <p className="about">배우가 언제, 어디로 걷는지<br />무대 위에 그려 두세요</p>
        <div className="starts">
          <button className="main" onClick={() => setCreating(true)}>+ 새 공연</button>
          <label className="file-button" title="내보낸 공연 파일을 열어요. 원래 있던 공연은 그대로예요">
            불러오기
            <input type="file" accept=".json,application/json" onChange={importFile} />
          </label>
        </div>

        <div className="home-notice" aria-live="polite">
          {message && <p>{message}</p>}
          {removed.map((show) => (
            <p key={show.id}>‘{show.title}’ 공연을 지웠어요. <button onClick={() => onRestore(show)}>되살리기</button></p>
          ))}
          {removed.length === 0 && shows.length === 0 && <p>아직 공연이 없어요. ‘+ 새 공연’을 눌러 첫 공연을 만들어 보세요.</p>}
        </div>

        {shows.length > 0 && <h2>내 공연</h2>}
        <ul className="shows">
          {latestFirst.map((show) => (
            <li key={show.id}>
              {renamingId === show.id ? (
                <TitleInput title={show.title} autoFocus onSave={(title) => onRename(show, title)} onDone={() => setRenamingId(null)} />
              ) : (
                <button className="open" title={detailOf(show)} onClick={() => onOpen(show)}>
                  <b>{show.title}</b>
                  <small>배역 {show.people.length}명, {show.acts.length}장, {editedAt(show.updatedAt)}</small>
                </button>
              )}
              <div className="tools">
                <IconButton shape="pencil" name={`${show.title} 이름 바꾸기`} onClick={() => setRenamingId(show.id)} />
                <IconButton shape="download" name={`${show.title} 내보내기`} hint="파일로 내려받아요. 음악 소리는 들어 있지 않아요" onClick={() => { download(show); setMessage(`‘${show.title}’ 공연을 파일로 내보냈어요. 음악 소리는 들어 있지 않아요`); }} />
                <IconButton shape="trash" name={`${show.title} 지우기`} onClick={() => onRemove(show)} />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <HomeStage />

      {creating && <ShowInfo show={null} onSave={onCreate} onClose={() => setCreating(false)} />}
    </main>
  );
}
