import { useRef } from "react";
import { isEnter } from "../model/common/keys.js";

// 바로 고치는 제목 칸. Enter를 누르거나 다른 곳을 누르면 저장하고, Esc면 그만둔다.
export default function TitleInput({ title, autoFocus = false, onSave, onDone }) {
  const cancelled = useRef(false);

  function onKeyDown(e) {
    if (isEnter(e.nativeEvent)) e.target.blur();
    if (e.key === "Escape" && !e.nativeEvent.isComposing) {
      cancelled.current = true;
      e.target.blur();
    }
  }

  function onBlur(e) {
    const next = e.target.value.trim();
    if (!cancelled.current && next && next !== title) onSave(next);
    else e.target.value = title; // 비웠거나 그만뒀으면 원래 제목으로
    cancelled.current = false;
    onDone?.();
  }

  return (
    <input
      key={title}
      className="title"
      title={title} // 길어서 잘린 제목도 마우스를 올리면 다 보이게
      aria-label="공연 제목"
      autoComplete="off"
      defaultValue={title}
      autoFocus={autoFocus}
      onFocus={(e) => autoFocus && e.target.select()}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
    />
  );
}
