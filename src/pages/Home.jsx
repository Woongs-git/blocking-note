import { useState } from "react";
import HomeStage from "./HomeStage.jsx";
import ShowInfo from "./ShowInfo.jsx";
import ShowPreview from "./ShowPreview.jsx";
import ConfirmDialog from "../common/ConfirmDialog.jsx";
import ErrorBoundary from "../common/ErrorBoundary.jsx";
import IconButton from "../common/IconButton.jsx";
import ThemeButton from "../common/ThemeButton.jsx";
import TitleInput from "../common/TitleInput.jsx";
import { songsOf } from "../model/music/songs.js";
import { NOT_SHOW_FILE, download, pickedShow } from "./showFiles.js";

// 공연이 하나도 없을 때. 다른 컴퓨터에서 만든 공연이 아직 안 왔을 수 있다
const EMPTY = {
  loading: "공연 불러오는 중",
  failed: "공연을 불러오지 못함. 저절로 다시 시도함",
  ready: "공연 없음. ‘+ 새 공연’으로 추가",
};

const editedAt = (time) => new Date(time).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });

const sizeOf = ({ people, acts }) => `배역 ${people.length}명, ${acts.length}장`;

// 고른 공연의 제목 밑에 적는 것
const detailOf = (show) =>
  [sizeOf(show), `무대 ${show.stage.width}×${show.stage.depth}m`, `${editedAt(show.updatedAt)}에 고침`, ...show.staff.map((s) => `${s.role} ${s.name}`.trim())].join(", ");

export default function Home({ user, onLogout, notices, listState, shows, removed, onCreate, onImport, onOpen, onRename, onRemove, onRestore }) {
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState(null); // 지울지 묻는 중인 공연
  const [renaming, setRenaming] = useState(false); // 고른 공연의 이름을 바꾸는 중인지
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState(""); // 하지 못한 일. 다른 색으로 보인다
  const [seenId, setSeenId] = useState(null); // 목록에서 고른 공연. 없으면 가장 최근에 고친 공연
  const latestFirst = [...shows].sort((a, b) => b.updatedAt - a.updatedAt);
  const seen = latestFirst.find((s) => s.id === seenId) ?? latestFirst[0];

  async function importFile(e) {
    const show = await pickedShow(e.target, shows);
    if (show === undefined) return;
    setMessage("");
    setFailure(show ? "" : NOT_SHOW_FILE);
    if (!show) return;
    onImport(show);
    setSeenId(show.id);
    const hasMusic = show.acts.some((act) => songsOf(act.items).length > 0);
    setMessage(`‘${show.title}’ 공연 불러옴.${hasMusic ? " 파일에 음악 소리는 없음. 내 계정에 없는 음악은 공연의 음악 막대를 눌러 선택" : ""}`);
  }

  return (
    <main className="home">
      <aside>
        <header>
          <img className="logo" src="/icon.svg" alt="" />
          <h1>블로킹 노트</h1>
          <span className="account" title={user.name}>{user.name}</span>
          <ThemeButton />
        </header>
        <ul className="shows" aria-label="내 공연">
          {latestFirst.map((show) => (
            <li key={show.id}>
              <button aria-current={show === seen} title="두 번 누르기: 공연 열기" onClick={() => setSeenId(show.id)} onDoubleClick={() => onOpen(show)}>
                <b>{show.title}</b>
                <small>{sizeOf(show)}</small>
              </button>
            </li>
          ))}
        </ul>
        <div className="home-notice" aria-live="polite">
          {notices.map((notice) => <p key={notice}>{notice}</p>)}
          {failure && <p className="bad">{failure}</p>}
          {message && <p>{message}</p>}
          {removed.map((show) => (
            <p key={show.id}>‘{show.title}’ 공연 삭제함 <button onClick={() => onRestore(show)}>되살리기</button></p>
          ))}
          {removed.length === 0 && shows.length === 0 && <p>{EMPTY[listState]}</p>}
        </div>
        <footer>
          <button className="main" onClick={() => setCreating(true)}>+ 새 공연</button>
          <label className="file-button" title="내보낸 공연 파일 열기 (기존 공연은 유지)">
            불러오기
            <input type="file" accept=".json,application/json" onChange={importFile} />
          </label>
          <button className="quiet" onClick={() => onLogout().catch(() => setFailure("로그아웃 실패. 인터넷 연결 확인"))}>로그아웃</button>
        </footer>
      </aside>

      <section className="seen" aria-label="고른 공연">
        {seen && (
          <>
            <div className="seen-bar">
              {renaming ? (
                <TitleInput title={seen.title} autoFocus onSave={(title) => onRename(seen, title)} onDone={() => setRenaming(false)} />
              ) : (
                <h2>{seen.title}</h2>
              )}
              <IconButton shape="pencil" name="이름 바꾸기" onClick={() => setRenaming(true)} />
              <IconButton shape="download" name="내보내기" hint="파일로 저장, 음악 소리 제외" onClick={() => { download(seen); setMessage(`‘${seen.title}’ 공연을 파일로 내보냄. 음악 소리 제외`); }} />
              <IconButton shape="trash" name="공연 삭제" onClick={() => setRemoving(seen)} />
              <button className="main" onClick={() => onOpen(seen)}>공연 열기</button>
            </div>
            <p>{detailOf(seen)}</p>
          </>
        )}
        {/* 그리다 문제가 생기는 공연이 있어도 목록은 열려 있게 */}
        {seen ? <ErrorBoundary key={seen.id} fallback={<HomeStage />}><ShowPreview show={seen} /></ErrorBoundary> : <HomeStage />}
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
