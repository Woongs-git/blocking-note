import { isEnter } from "../model/common/keys.js";

// 이름 하나를 적는 작은 칸. 그룹, 배역, 대도구 이름에 함께 쓴다
export default function InlineForm({ label, start = "", button, onSubmit, onClose }) {
  function submit(e) {
    e.preventDefault();
    const name = e.target.elements.name.value.trim();
    if (!name) return e.target.elements.name.focus();
    onSubmit(name);
    onClose();
  }

  function onKeyDown(e) {
    if (e.key === "Enter" && !isEnter(e.nativeEvent)) e.preventDefault(); // 한글을 조합하는 중
    if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
    e.stopPropagation(); // 고른 인물까지 놓지 않게
    onClose();
  }

  return (
    <form className="inline-form" onSubmit={submit}>
      <input name="name" aria-label={label} placeholder={label} defaultValue={start} autoFocus autoComplete="off" onFocus={(e) => e.target.select()} onKeyDown={onKeyDown} />
      <button className="main">{button}</button>
      <button type="button" onClick={onClose}>취소</button>
    </form>
  );
}
