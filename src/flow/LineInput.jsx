import { useEffect, useRef, useState } from "react";
import IconButton from "../common/IconButton.jsx";
import { NOTE_KINDS } from "../model/flow/notes.js";
import { isEnter } from "../model/common/keys.js";
import { PACES, paceOf } from "../model/stage/path.js";

const EXAMPLES = { direction: "예: 창밖을 본다", cue: "예: 천둥소리" };

// 대사 칸. 고른 사람이 곧 말하는 사람이다. 아무도 고르지 않았으면 noteKind(지문이나 음향·조명)로 적는다
// 고치는 중에 다른 곳을 누르면 onSave로 글만 저장한다
// draft.line: 넣지 않은 새 대사. 막대를 누르거나 화면이 새로 열려도 남는다
export default function LineInput({ draft, owner, noteKind, editing, onSubmit, onSave }) {
  const [text, setText] = useState(draft.line);
  const wasEditing = useRef(false);

  // 대사 막대를 누르면 그 글이 나오고, 고치기가 풀리면 적던 글이 돌아온다
  useEffect(() => {
    if (editing) setText(editing.text);
    else if (wasEditing.current) setText(draft.line);
    wasEditing.current = Boolean(editing);
  }, [editing?.id, editing?.text]);

  function submit() {
    if (!text.trim()) return;
    onSubmit(text.trim());
    change("");
  }

  function change(next) {
    setText(next);
    if (!editing) draft.line = next;
  }

  function saveEdited() {
    if (!editing) return;
    const next = text.trim();
    if (!next) setText(editing.text); // 비운 채로 떠나면 원래 글로
    else if (next !== editing.text) onSave(next);
  }

  return (
    <form className="line-input" onSubmit={(e) => { e.preventDefault(); submit(); e.target.elements.line.focus(); }}>
      <label htmlFor="line" className="tinted" style={{ "--color": owner?.color }}>
        {owner ? `${owner.name}의 대사` : NOTE_KINDS[noteKind]}{editing && " 수정"}
      </label>
      <textarea
        id="line"
        name="line"
        rows="1"
        autoComplete="off"
        placeholder={owner ? "입력 후 Enter" : `${EXAMPLES[noteKind]} (인물 선택: 대사)`}
        value={text}
        data-saved={editing?.text}
        onChange={(e) => change(e.target.value.replace(/\s*\n\s*/g, " "))} // 칸이 좁아 여러 줄로 보일 뿐, 대사는 한 줄이다
        onBlur={saveEdited}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (isEnter(e.nativeEvent)) e.target.form.requestSubmit(); // 한글을 조합하는 중이면 아직 넣지 않는다
        }}
      />
      <IconButton shape={editing ? "pencil" : "enter"} name={editing ? "수정" : "넣기"} keys="Enter" className="icon" />
    </form>
  );
}

// 고른 이동의 빠르기. moves가 여럿이면 한꺼번에 바꾼다
export function PaceSelect({ moves, onChange }) {
  const paces = new Set(moves.map(paceOf));
  const pace = paces.size === 1 ? [...paces][0] : null;
  return (
    <label className="memo">
      빠르기{" "}
      <select value={pace ?? ""} onChange={(e) => { e.target.blur(); onChange(e.target.value); }}>
        {!pace && <option value="" disabled>{paces.size > 1 ? "여러 가지" : "직접 맞춤"}</option>}
        {Object.entries(PACES).map(([key, { name }]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
  );
}

// 이동 막대에 붙이는 메모. Enter를 누르거나 다른 곳을 누르면 저장한다
export function MemoInput({ item, onSave }) {
  return (
    <label className="memo">
      이동 메모{" "}
      <input
        key={`${item.id}-${item.memo}`}
        defaultValue={item.memo}
        placeholder="예: 뛰지 말고 천천히"
        autoComplete="off"
        onBlur={(e) => { if (e.target.value.trim() !== item.memo) onSave(e.target.value.trim()); }}
        onKeyDown={(e) => { if (isEnter(e.nativeEvent)) e.target.blur(); }}
      />
    </label>
  );
}
