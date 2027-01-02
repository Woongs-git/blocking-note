import { useEffect, useRef, useState } from "react";
import IconButton from "../common/IconButton.jsx";
import { NOTE_KINDS } from "../model/flow/notes.js";
import { isEnter } from "../model/common/keys.js";

// 대본의 줄 사이에 새 줄을 적는 칸. who: 배역이나 그룹의 id, 또는 지문("direction")과 음향·조명("cue")
// Enter로 넣으면 새 줄 아래에 다시 열려서, 이어서 적을 수 있다
export default function AddLine({ show, who, onWho, onAdd, onClose }) {
  const [text, setText] = useState("");
  const form = useRef(null);
  const field = useRef(null);
  useEffect(() => {
    field.current.focus({ preventScroll: true });
    form.current.scrollIntoView({ block: "nearest" });
  }, []);

  function submit(e) {
    e.preventDefault();
    if (text.trim()) onAdd(text.trim());
  }

  // 아무것도 적지 않고 다른 곳을 누르면 닫힌다
  function leave(e) {
    if (!text.trim() && !e.currentTarget.contains(e.relatedTarget)) onClose();
  }

  return (
    <form ref={form} className="add-line" onSubmit={submit} onBlur={leave} onKeyDown={(e) => { if (e.key === "Escape" && !e.nativeEvent.isComposing) { e.stopPropagation(); onClose(); } }}>
      <select aria-label="누구의 말인지" value={who} onChange={(e) => { onWho(e.target.value); field.current.focus(); }}>
        {[...show.groups, ...show.people].map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        {Object.entries(NOTE_KINDS).map(([kind, name]) => <option key={kind} value={kind}>{name}</option>)}
      </select>
      <IconButton type="button" shape="close" name="그만두기" keys="Esc" className="icon" onClick={onClose} />
      <textarea
        ref={field}
        rows="1"
        aria-label="넣을 글"
        placeholder="입력 후 Enter"
        autoComplete="off"
        value={text}
        onChange={(e) => setText(e.target.value.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (isEnter(e.nativeEvent)) form.current.requestSubmit();
        }}
      />
      <IconButton shape="enter" name="넣기" keys="Enter" className="icon" />
    </form>
  );
}
