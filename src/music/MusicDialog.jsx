import { useEffect, useRef, useState } from "react";
import { api } from "../common/api.js";
import Modal from "../common/Modal.jsx";
import { timeAtSecond } from "../model/flow/flow.js";
import { fileOf } from "../model/music/songs.js";
import { canReuse } from "../model/music/upload.js";
import { musicIds, musicLength, saveMusic } from "./musicStore.js";

// 그 순간 서버에 있는 음악들의 이름표. 물어보지 못했으면 null
const idsOnServer = (userId) => api.listMusic(userId).then(({ status, data }) => (status === 200 ? data : null), () => null);

// 노래를 넣는 창. song이 있으면 파일이 없어진 그 노래의 파일을 다시 고른다. fits(길이): 그 노래에 맞는 파일인지
// 파일은 먼저 이 브라우저에 저장하고, 서버에는 useMusicUpload.js가 올린다
// hasLines: 넣을 자리 뒤에 대사나 지문이 있는지
export default function MusicDialog({ userId, song, fits, hasLines, onChoose, onClose }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [push, setPush] = useState(false); // 뒤의 대사를 노래가 끝난 뒤로 보낼지

  // 파일을 읽는 사이에 창을 닫았으면 넣지 않는다
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  async function choose(e) {
    const file = e.target.files[0];
    e.target.value = ""; // 같은 파일을 다시 골라도 알아채게
    if (!file) return;
    setBusy(true);
    setMessage("음악 추가 중…");
    let problem = "읽을 수 없는 파일. mp3, m4a, wav 파일 선택";
    try {
      const length = await musicLength(file);
      problem = "음악 저장 실패. 컴퓨터의 빈 공간 확인 필요";
      if (!open.current) return;
      const d = timeAtSecond(length);
      if (song && !fits(d)) {
        setMessage("원래 음악보다 짧은 파일. 같은 음악의 파일 선택");
        return setBusy(false);
      }
      const isFree = song && canReuse(fileOf(song), await musicIds(), await idsOnServer(userId));
      const id = isFree ? fileOf(song) : crypto.randomUUID();
      await saveMusic(id, file);
      if (!open.current) return;
      const name = file.name.normalize("NFC").replace(/\.[^.]+$/, ""); // 맥의 한글 파일 이름은 자음과 모음이 나뉘어 있다
      onChoose({ id, type: "song", name, t: 0, d }, hasLines && push);
      onClose();
    } catch {
      if (!open.current) return;
      setMessage(problem);
      setBusy(false);
    }
  }

  return (
    <Modal title={song ? "음악 파일 고르기" : "음악 넣기"} className="music" onClose={onClose}>
      {song ? <p><b>{song.name}</b><br />이 컴퓨터와 서버에 음악 파일 없음. 음악 파일 선택</p>
        : <p>시작 위치: 막대 칸의 ‘지금’. 한 장에 여러 곡 추가 가능. 음악 구간의 막대는 음악의 그 순간에 고정됨</p>}
      {!song && hasLines && (
        <label className="check">
          <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} /> 뒤의 대사와 이동을 음악 뒤로 밀기
        </label>
      )}
      <div className="answers">
        <label className="file-button">
          음악 파일 고르기
          <input type="file" accept="audio/*,.mp3,.m4a,.wav" disabled={busy} onChange={choose} />
        </label>
      </div>
      <p className="note" role="status">{message || "서버에 저절로 저장됨. 내 계정에서만 들을 수 있음"}</p>
    </Modal>
  );
}
