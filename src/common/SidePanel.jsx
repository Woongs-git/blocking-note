import DragEdge from "./DragEdge.jsx";
import { PANEL, panelWidth } from "../model/flow/panel.js";

// 무대 오른쪽 칸. 왼쪽 경계를 끌면 폭이 바뀌고, 두 번 누르면 처음 폭으로 돌아간다
export default function SidePanel({ width, onResize, children }) {
  const fit = (next) => panelWidth(next, window.innerWidth);
  return (
    <>
      <DragEdge
        axis="x"
        size={fit(width)}
        min={PANEL.min}
        max={fit(Infinity)}
        label="대본 칸 폭"
        title="끌기: 대본 칸 폭 조절 / 두 번 누르기: 처음 폭으로"
        onResize={(next) => onResize(fit(next))}
        onReset={() => onResize(PANEL.start)}
      />
      <div className="side" style={{ width: fit(width) }}>{children}</div>
    </>
  );
}
