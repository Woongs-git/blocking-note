import { memo, useRef } from "react";
import { snapTime } from "../model/flow/flow.js";
import { clamp } from "../model/stage/stage.js";

const MANY = 60; // 대사가 이보다 많으면 점이 서로 붙어서, 가는 눈금으로 그린다
const NEAR = 8; // 점에 이만큼(픽셀) 가까이 누르면 그 대사로 간다

const percent = (t, total) => `${total > 0 ? Math.min(1, t / total) * 100 : 0}%`;

// 대사가 시작되는 곳의 점. 재생하는 동안 줄은 1초에 수십 번 다시 그리지만, 점은 대본이 바뀔 때만 그린다
const Dots = memo(function Dots({ show, items, total }) {
  const ownerOf = (line) => show.groups.find((g) => g.id === line.groupId) ?? show.people.find((p) => p.id === line.personId);
  return linesOf(items).map((line) => {
    const owner = ownerOf(line);
    return <i key={line.id} title={owner ? `${owner.name}: ${line.text}` : line.text} style={{ left: percent(line.t, total), "--color": owner?.color }} />;
  });
});
const linesOf = (items) => items.filter((i) => i.type === "line");

// 막대 칸이 안 보일 때 재생 줄 위에 나오는 얇은 시간 줄. 누르거나 끌면 그때로 간다
export default function TimeLine({ show, items, now, total, onSeek }) {
  const track = useRef(null);
  const seeking = useRef(false);

  function seek({ clientX }) {
    const { left, width } = track.current.getBoundingClientRect();
    const starts = linesOf(items).map((line) => ({ ...line, d: 0 }));
    onSeek(snapTime(starts, clamp((clientX - left) / width, 0, 1) * total, { near: (NEAR / width) * total }));
  }

  function start(e) {
    if (e.button !== 0 || total === 0) return;
    document.activeElement?.blur(); // 적던 메모를 먼저 저장한다
    e.currentTarget.setPointerCapture(e.pointerId); // 줄을 벗어나도 계속 따라오게
    seeking.current = true;
    seek(e);
  }
  const stop = () => { seeking.current = false; };

  return (
    <div className="time-line" role="slider" tabIndex={0} aria-label="장의 어디쯤인지. ←, →: 하나씩 넘기기" aria-valuemin={0} aria-valuemax={100} aria-valuenow={total > 0 ? Math.round(Math.min(1, now / total) * 100) : 0}
      onPointerDown={start} onPointerMove={(e) => seeking.current && seek(e)} onPointerUp={stop} onPointerCancel={stop}>
      <div ref={track} className={linesOf(items).length > MANY ? "many" : undefined}>
        <s style={{ width: percent(now, total) }} />
        <Dots show={show} items={items} total={total} />
        <u style={{ left: percent(now, total) }} />
      </div>
    </div>
  );
}
