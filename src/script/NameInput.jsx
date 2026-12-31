import { useState } from "react";
import { isEnter } from "../model/common/keys.js";

// 앱이 못 찾은 등장인물의 이름을 적는 칸. 대본 창의 form 안에 있어서 따로 form을 쓰지 않는다
export default function NameInput({ autoFocus, onAdd, onClose }) {
  const [name, setName] = useState("");

  function add() {
    const clean = name.normalize("NFC").replace(/[[\]:：]/g, "").trim();
    if (!clean) return;
    onAdd(clean);
    setName("");
  }

  function onKeyDown(e) {
    if (e.key === "Enter") e.preventDefault(); // 대본 넣기가 눌리지 않게
    if (isEnter(e.nativeEvent)) add();
    if (e.key === "Escape" && onClose && !e.nativeEvent.isComposing) { e.preventDefault(); onClose(); } // 창까지 닫히지 않게
  }

  return (
    <span className="name-input">
      <input aria-label="추가할 등장인물 이름" placeholder="빠진 등장인물 이름" autoFocus={autoFocus} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={onKeyDown} />
      <button type="button" disabled={!name.trim()} onClick={add}>추가</button>
      {onClose && <button type="button" onClick={onClose}>취소</button>}
    </span>
  );
}
