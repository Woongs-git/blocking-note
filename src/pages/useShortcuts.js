import { useEffect, useRef } from "react";
import { isTextField } from "../model/keys.js";

// 공연 화면의 단축키. off면(묻는 창이 떠 있으면) 받지 않는다. can...은 지금 그 일을 할 수 있는지
export function useShortcuts({ off, canCancel, canNudgeStarts, canNudgeItem, onUndo, onCancel, onNudgeStarts, onNudgeItem, onDelete, onSplit, onStep, onPlay }) {
  const usedAlt = useRef(false); // ⌥(Alt)를 누른 채 끌거나 화살표를 눌렀는지
  const pressing = useRef(false); // 그리거나 끄는 중에는 자판으로 고치지 않는다
  useEffect(() => {
    const down = (e) => { usedAlt.current ||= e.altKey; pressing.current = !e.target.closest?.("select"); }; // 고르는 목록이 뜨면 손을 뗀 것을 알 수 없다
    const up = () => { pressing.current = false; };
    // 윈도우 브라우저는 Alt를 떼면 메뉴로 넘어간다. 우리가 쓴 Alt라면 막는다
    const release = (e) => {
      if (e.key !== "Alt") return;
      if (usedAlt.current) e.preventDefault();
      usedAlt.current = false;
    };
    window.addEventListener("keyup", release, true);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("contextmenu", up, true); // 메뉴가 떠도 손을 뗀 것을 알 수 없다
    return () => {
      window.removeEventListener("keyup", release, true);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("contextmenu", up, true);
    };
  }, []);

  useEffect(() => {
    function onKeyDown(e) {
      if (off || pressing.current) return;
      const field = isTextField(e.target) ? e.target : null;
      const onSelect = e.target.tagName === "SELECT"; // 화살표로 목록을 고르는 중
      const free = !field && !onSelect && !e.defaultPrevented && !e.metaKey && !e.ctrlKey;
      const bare = free && !e.altKey;
      const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      // 한글 입력 상태에서는 e.key가 "ㅋ"일 수 있어서 자판의 위치(code)로 확인한다
      const isUndo = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.code === "KeyZ";
      if (isUndo) {
        if (field?.value) return; // 글을 쓰는 중이면 글자를 되돌리게 브라우저에 맡긴다
        e.preventDefault();
        onUndo();
      } else if (e.key === "Escape" && !field?.value && !e.isComposing && canCancel) {
        field?.blur();
        onCancel();
      } else if (free && e.altKey && arrow && canNudgeStarts) {
        e.preventDefault(); // 윈도우의 Alt+←는 앞 페이지로 돌아가는 키다
        usedAlt.current = true;
        onNudgeStarts(arrow, e.shiftKey ? 1 : 0.25);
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
        onPlay();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
}
