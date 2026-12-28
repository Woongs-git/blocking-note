import { useState } from "react";
import HomeStage from "./HomeStage.jsx";
import ShowInfo from "./ShowInfo.jsx";
import ShowPreview from "./ShowPreview.jsx";
import ConfirmDialog from "../common/ConfirmDialog.jsx";
import ErrorBoundary from "../common/ErrorBoundary.jsx";
import IconButton from "../common/IconButton.jsx";
import ThemeButton from "../common/ThemeButton.jsx";
import TitleInput from "../common/TitleInput.jsx";
import { fileNameOf, readShowFile, showFileText } from "../model/show/showFile.js";
import { songsOf } from "../model/music/songs.js";

const BIGGEST = 20_000_000; // 바이트. 공연 파일은 커도 몇 MB라서, 음악이나 영상을 잘못 골랐을 때 읽지 않는다

// 공연이 하나도 없을 때. 다른 컴퓨터에서 만든 공연이 아직 안 왔을 수 있다
const EMPTY = {
  loading: "공연 불러오는 중",
  failed: "공연을 불러오지 못함. 저절로 다시 시도함",
  ready: "공연 없음. ‘+ 새 공연’으로 추가",
};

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

export default function Home({ user, onLogout, notices, listState, shows, removed, onCreate, onImport, onOpen, onRename, onRemove, onRestore }) {
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState(null); // 지울지 묻는 중인 공연
  const [renamingId, setRenamingId] = useState(null);
  const [message, setMessage] = useState("");
  const [seenId, setSeenId] = useState(null); // 무대에 미리 보여 줄 공연. 마지막으로 마우스를 올린 티켓
  const latestFirst = [...shows].sort((a, b) => b.updatedAt - a.updatedAt);
  const seen = latestFirst.find((s) => s.id === seenId) ?? latestFirst[0];

  async function importFile(e) {
    const file = e.target.files[0];
    e.target.value = ""; // 같은 파일을 다시 골라도 알아채게
    if (!file) return;
    const text = file.size > BIGGEST ? "" : await file.text().catch(() => "");
    const show = readShowFile(text, crypto.randomUUID(), shows.map((s) => s.title));
    if (!show) return setMessage("블로킹 노트 공연 파일이 아님. ‘블로킹.json’으로 끝나는 파일 선택");
    onImport(show);
    const hasMusic = show.acts.some((act) => songsOf(act.items).length > 0);
    setMessage(`‘${show.title}’ 공연 불러옴.${hasMusic ? " 음악 소리는 포함되지 않음. 음악이 없으면 공연의 음악 막대를 눌러 음원 선택" : ""}`);
  }

  return (
    <main className="home">
      <header>
        <img className="logo" src="/icon.svg" alt="" />
        <h1>블로킹 노트</h1>
        <span className="account" title={user.name}>{user.name}</span>
        <button className="quiet logout" onClick={() => onLogout().catch(() => setMessage("로그아웃 실패. 인터넷 연결 확인"))}>로그아웃</button>
        <ThemeButton />
      </header>

      {/* 그리다 문제가 생기는 공연이 있어도 목록은 열려 있게 */}
      {seen ? <ErrorBoundary key={seen.id} fallback={<HomeStage />}><ShowPreview show={seen} /></ErrorBoundary> : <HomeStage />}

      <div className="home-notice" aria-live="polite">
        {notices.map((notice) => <p key={notice}>{notice}</p>)}
        {message && <p>{message}</p>}
        {removed.map((show) => (
          <p key={show.id}>‘{show.title}’ 공연 삭제함 <button onClick={() => onRestore(show)}>되살리기</button></p>
        ))}
        {removed.length === 0 && shows.length === 0 && <p>{EMPTY[listState]}</p>}
      </div>

      <section className="box-office">
        <div className="starts">
          <button className="main" onClick={() => setCreating(true)}>+ 새 공연</button>
          <label className="file-button" title="내보낸 공연 파일 열기 (기존 공연은 유지)">
            불러오기
            <input type="file" accept=".json,application/json" onChange={importFile} />
          </label>
        </div>
        <ul className="shows" aria-label="내 공연">
          {latestFirst.map((show) => (
            <li key={show.id} className={show === seen ? "seen" : undefined} onPointerEnter={() => setSeenId(show.id)} onFocus={() => setSeenId(show.id)}>
              {renamingId === show.id ? (
                <TitleInput title={show.title} autoFocus onSave={(title) => onRename(show, title)} onDone={() => setRenamingId(null)} />
              ) : (
                <button className="open" title={detailOf(show)} onClick={() => onOpen(show)}>
                  <b>{show.title}</b>
                  <small>배역 {show.people.length}명 · {show.acts.length}장</small>
                  <small>{editedAt(show.updatedAt)}</small>
                </button>
              )}
              <div className="tools">
                <IconButton shape="pencil" name={`${show.title} 이름 바꾸기`} onClick={() => setRenamingId(show.id)} />
                <IconButton shape="download" name={`${show.title} 내보내기`} hint="파일로 저장, 음악 소리 제외" onClick={() => { download(show); setMessage(`‘${show.title}’ 공연을 파일로 내보냄. 음악 소리 제외`); }} />
                <IconButton shape="trash" name={`${show.title} 삭제`} onClick={() => setRemoving(show)} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      {creating && <ShowInfo show={null} onSave={onCreate} onClose={() => setCreating(false)} />}
      {removing && (
        <ConfirmDialog title={`‘${removing.title}’ 삭제`} button="삭제" onConfirm={() => onRemove(removing)} onClose={() => setRemoving(null)}>
          배역 {removing.people.length}명과 {removing.acts.length}개 장의 대사, 동선이 모두 삭제됨. 새로고침하면 되살릴 수 없음
        </ConfirmDialog>
      )}
    </main>
  );
}
