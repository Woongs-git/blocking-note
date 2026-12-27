import DragEdge from "./DragEdge.jsx";
import { PANEL, panelWidth } from "../model/panel.js";

// 무대 왼쪽 칸. 오른쪽 경계를 끌면 폭이 바뀌고, 두 번 누르면 처음 폭으로 돌아간다
export default function SidePanel({ width, onResize, children }) {
  const fit = (next) => panelWidth(next, window.innerWidth);
  return (
    <>
      <div className="side" style={{ width: fit(width) }}>{children}</div>
      <DragEdge
        axis="x"
        size={fit(width)}
        min={PANEL.min}
        max={fit(Infinity)}
        label="대본 칸 폭"
        title="끌면 대본 칸의 폭이 바뀌어요. 두 번 누르면 처음 폭으로 돌아가요"
        onResize={(next) => onResize(fit(next))}
        onReset={() => onResize(PANEL.start)}
      />
    </>
  );
}
