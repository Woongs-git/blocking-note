import { useEffect, useRef, useState } from "react";
import Modal from "../common/Modal.jsx";
import { timeAtSecond } from "../model/music.js";
import { musicLength, saveMusic } from "./musicStore.js";

// 노래를 넣는 창. song이 있으면 파일이 없어진 그 노래의 파일을 다시 고른다. 파일은 이 브라우저에만 저장된다
// hasLines: 넣을 자리 뒤에 대사나 지문이 있는지
export default function MusicDialog({ song, hasLines, onChoose, onClose }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [push, setPush] = useState(true); // 뒤의 대사를 노래가 끝난 뒤로 보낼지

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
    setMessage("음악을 넣는 중이에요…");
    let problem = "이 파일은 소리로 읽을 수 없어요. mp3, m4a, wav 파일로 골라 주세요";
    try {
      const length = await musicLength(file);
      problem = "음악을 저장하지 못했어요. 컴퓨터의 빈 공간을 확인해 주세요";
      const id = crypto.randomUUID();
      if (!open.current) return;
      await saveMusic(id, file);
      if (!open.current) return;
      const name = file.name.normalize("NFC").replace(/\.[^.]+$/, ""); // 맥의 한글 파일 이름은 자음과 모음이 나뉘어 있다
      onChoose({ id, type: "song", name, t: 0, d: timeAtSecond(length) }, hasLines && push);
      onClose();
    } catch {
      if (!open.current) return;
      setMessage(problem);
      setBusy(false);
    }
  }

  return (
    <Modal title={song ? "음악 파일 다시 고르기" : "음악 넣기"} className="music" onClose={onClose}>
      {song ? <p><b>{song.name}</b><br />이 브라우저에 음악 파일이 없어요. 다시 골라 주세요.</p>
        : <p>막대 칸의 ‘지금’에서 시작해요. 한 장에 여러 곡을 넣을 수 있고, 음악이 나오는 동안에는 막대가 음악의 그 순간에 고정돼요.</p>}
      {!song && hasLines && (
        <label className="check">
          <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} /> 뒤의 대사와 이동은 이 음악이 끝난 다음에 하기
        </label>
      )}
      <div className="answers">
        <label className="file-button">
          음악 파일 고르기
          <input type="file" accept="audio/*,.mp3,.m4a,.wav" disabled={busy} onChange={choose} />
        </label>
      </div>
      <p className="note" role="status">{message || "파일은 이 브라우저에만 저장돼요. 인터넷에 올라가지 않아요."}</p>
    </Modal>
  );
}
