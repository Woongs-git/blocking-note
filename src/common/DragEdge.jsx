import { useRef } from "react";

// 끌어서 칸의 크기를 바꾸는 경계. axis가 "x"면 왼쪽으로, "y"면 위로 끌 때 커진다
export default function DragEdge({ axis, size, min, max, step = 20, label, title, onResize, onReset }) {
  const grab = useRef(null); // 끄는 동안 { at: 잡은 곳, size: 그때의 크기 }
  const across = axis === "x";
  const at = (e) => -(across ? e.clientX : e.clientY); // 칸이 경계의 오른쪽이나 아래에 있어서 뒤집는다

  function start(e) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId); // 경계를 벗어나도 계속 따라오게
    grab.current = { at: at(e), size };
  }

  function onKeyDown(e) {
    const way = (across ? { ArrowLeft: 1, ArrowRight: -1 } : { ArrowDown: -1, ArrowUp: 1 })[e.key];
    if (!way) return;
    e.preventDefault();
    onResize(size + way * step);
  }

  return (
    <div
      className={across ? "edge edge-x" : "edge edge-y"}
      role="separator"
      aria-orientation={across ? "vertical" : "horizontal"}
      aria-label={label}
      aria-valuenow={Math.round(size)}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title={title}
      onPointerDown={start}
      onPointerMove={(e) => grab.current && onResize(grab.current.size + at(e) - grab.current.at)}
      onPointerUp={() => { grab.current = null; }}
      onPointerCancel={() => { grab.current = null; }}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  );
}
