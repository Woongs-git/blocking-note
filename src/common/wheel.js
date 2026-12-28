import { clamp } from "../model/stage/stage.js";

// 트랙패드와 마우스 휠을 한 가지 방식으로 받는다
//   onPinch(factor, e): 두 손가락 벌리기나 ⌘(Ctrl)+휠. factor가 1보다 크면 크게
//   onScroll(dx, dy, e): 두 손가락 밀기나 휠. 직접 처리했으면 true를 돌려준다
// React의 onWheel로는 웹페이지가 함께 커지는 것을 막을 수 없어서 직접 붙인다
export function listenWheel(element, { onPinch, onScroll }) {
  function wheel(e) {
    const line = e.deltaMode === 1 ? 16 : 1; // 픽셀이 아니라 줄 수로 알려 주는 마우스도 있다
    if (e.ctrlKey || e.metaKey) { // 크롬은 벌리기를 Ctrl+휠로 알려 준다
      e.preventDefault();
      onPinch(Math.exp(-clamp(e.deltaY * line, -25, 25) * 0.012), e); // 휠 한 칸에 너무 커지지 않게
    } else if (onScroll(e.deltaX * line, e.deltaY * line, e)) e.preventDefault();
  }

  // 사파리는 벌리기를 따로 알려 준다. scale은 벌리기 시작한 때부터 몇 배인지
  let last = 1;
  function gestureStart(e) {
    e.preventDefault();
    last = 1;
  }
  function gestureChange(e) {
    e.preventDefault();
    onPinch(e.scale / last, e);
    last = e.scale;
  }

  const listeners = { wheel, gesturestart: gestureStart, gesturechange: gestureChange };
  for (const [name, fn] of Object.entries(listeners)) element.addEventListener(name, fn, { passive: false });
  return () => {
    for (const [name, fn] of Object.entries(listeners)) element.removeEventListener(name, fn);
  };
}
