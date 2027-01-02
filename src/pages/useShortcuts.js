import { useEffect, useRef } from "react";
import { hasOwnUndo, isCommand, isTextField } from "../model/common/keys.js";

// 공연 화면의 단축키. off면(묻는 창이 떠 있으면) 받지 않는다. can...은 지금 그 일을 할 수 있는지
// viewOnly면(무대만 보는 중이면) 재생과 넘기기, 끝내는 Esc만 받는다
export function useShortcuts({ off, viewOnly, canCancel, canNudgeStarts, canNudgeItem, onUndo, onSave, onCancel, onNudgeStarts, onNudgeItem, onDelete, onSplit, onStep, onPlay, onCopy, onPaste }) {
  const pressing = useRef(false); // 그리거나 끄는 중에는 자판으로 고치지 않는다
  useEffect(() => {
    const down = (e) => { pressing.current = !e.target.closest?.("select"); }; // 고르는 목록이 뜨면 손을 뗀 것을 알 수 없다
    const up = () => { pressing.current = false; };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("contextmenu", up, true); // 메뉴가 떠도 손을 뗀 것을 알 수 없다
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("contextmenu", up, true);
    };
  }, []);

  useEffect(() => {
    function onKeyDown(e) {
      const isSave = isCommand(e) && !e.shiftKey && !e.altKey && e.code === "KeyS";
      if (isSave) e.preventDefault(); // 브라우저의 "웹페이지 저장" 창이 뜨지 않게
      if (off || pressing.current) return;
      if (isSave) return e.repeat ? undefined : onSave();
      if (e.key === "Escape" && document.querySelector(".drop-menu:popover-open")) return; // 메뉴만 닫힌다
      const field = isTextField(e.target) ? e.target : null;
      const onSelect = e.target.tagName === "SELECT"; // 화살표로 목록을 고르는 중
      const free = !field && !onSelect && !e.defaultPrevented && !e.altKey;
      const bare = free && !isCommand(e);
      const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (viewOnly && !(e.key === "Escape" || (bare && !e.shiftKey && (arrow?.[0] || e.code === "Space")))) return;
      // 한글 입력 상태에서는 e.key가 "ㅋ"일 수 있어서 자판의 위치(code)로 확인한다
      const isUndo = isCommand(e) && !e.shiftKey && !e.altKey && e.code === "KeyZ";
      if (isUndo) {
        if (field && hasOwnUndo(field)) return; // 글을 쓰는 중이면 글자를 되돌리게 브라우저에 맡긴다
        e.preventDefault();
        onUndo();
      } else if (e.key === "Escape" && !field?.value && !e.isComposing && canCancel) {
        field?.blur();
        onCancel();
      } else if (free && isCommand(e) && !e.shiftKey && ["KeyC", "KeyV"].includes(e.code)) {
        if (e.repeat || String(getSelection())) return; // 화면의 글자를 골랐으면 브라우저가 그 글자를 복사한다
        if (e.code === "KeyC" ? onCopy() : onPaste()) e.preventDefault();
      } else if (free && isCommand(e) && arrow) {
        e.preventDefault(); // 맥의 ⌘+←는 앞 페이지로 돌아가는 키라서, 고른 배역이 없을 때도 막는다
        if (canNudgeStarts) onNudgeStarts(arrow, e.shiftKey ? 1 : 0.25);
      } else if (bare && arrow?.[0] && e.shiftKey && canNudgeItem) {
        e.preventDefault();
        onNudgeItem(arrow[0] * 0.5);
      } else if (!field && !onSelect && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        if (e.repeat) return; // 꾹 눌러도 하나만 지운다
        onDelete();
      } else if (bare && e.code === "KeyS" && !e.shiftKey) {
        if (!e.repeat) onSplit();
      } else if (bare && arrow?.[0] && !e.shiftKey) {
        e.preventDefault();
        onStep(arrow[0]);
      } else if (!field && e.code === "Space" && !e.target.closest?.("button, input, select")) {
        e.preventDefault();
        if (!e.repeat) onPlay(); // 꾹 눌러도 한 번만
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
}
