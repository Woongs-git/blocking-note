import { useState } from "react";
import Modal from "../common/Modal.jsx";
import { isEnter } from "../model/common/keys.js";
import { parseNames } from "../model/show/show.js";

export default function NamesDialog({ onSubmit, onClose }) {
  const [text, setText] = useState("");

  function submit(e) {
    e.preventDefault();
    const names = parseNames(text);
    if (names.length === 0) return;
    onSubmit(names);
    onClose();
  }

  return (
    <Modal title="배역 이름 입력" onClose={onClose}>
      <form onSubmit={submit}>
        <p>여러 명은 쉼표로 구분<br /><b>앙상블 10명</b>처럼 입력하면 한 그룹으로 추가</p>
        <input
          className="wide"
          aria-label="배역 이름"
          placeholder="민수, 지영, 앙상블 10명"
          autoComplete="off"
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !isEnter(e.nativeEvent)) e.preventDefault(); }}
        />
        <div className="answers">
          <button type="button" onClick={onClose}>닫기</button>
          <button className="main">넣기</button>
        </div>
      </form>
    </Modal>
  );
}
