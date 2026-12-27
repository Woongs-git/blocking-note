import { useRef, useState } from "react";
import { distance, isBackstage, pathsFrom, pointAlong, trimEnd } from "./model/path.js";
import { addMoves, positionAt, shownPath } from "./model/show.js";
import { STAGE_X, clampOffset, clampPoint, idsInBox, positionLabel } from "./model/stage.js";

// 무대 1칸 = 그림 50칸. 그림(SVG)은 y가 아래로 커지므로 업 방향을 뒤집는다.
const UNIT = 50;
const X = (x) => x * UNIT;
const Y = (y) => 500 - y * UNIT;
const NUMBERS = [10, 8, 6, 4, 2, 0];

const DRAG_PIXELS = 5; // 이보다 적게 움직이면 클릭
const POINT_GAP = 0.12; // 길에 점을 찍는 간격
const MISS = 0.3; // 가장자리를 살짝 벗어난 클릭까지는 무대로 봐 준다
const ARROW_GAP = 0.52; // 화살촉이 점에 가리지 않게 비우는 길이

export default function Stage({
  show, cueId, progress, focusId, picked, placing, onPick, onPickMany, onPlace, onMovePiece, onDraw, onClickFloor, onDragText,
}) {
  const svgRef = useRef(null);
  const gesture = useRef(null); // 누르고 있는 동안의 정보. 화면을 다시 그리지 않아도 바로 바뀐다
  const [draft, setDraft] = useState(null); // 그리는 중인 길 { [personId]: path }
  const [pieceDraft, setPieceDraft] = useState(null); // 옮기는 중인 대도구 { id, x, y }
  const [box, setBox] = useState(null); // 끌고 있는 선택 네모의 두 꼭짓점 { a, b }

  const standing = (id) => positionAt(show, id, placing ? null : cueId); // 지금 화면에 서 있는 곳

  // 화면 픽셀 → 무대 좌표
  function toStage(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svgRef.current.getScreenCTM().inverse());
    return { x: p.x / UNIT, y: (500 - p.y) / UNIT };
  }

  function start(e) {
    if (gesture.current || e.button !== 0 || progress !== null) return; // progress가 있으면 재생 중
    const id = e.target.closest("[data-person]")?.dataset.person;
    const pieceId = e.target.closest("[data-piece]")?.dataset.piece;
    svgRef.current.setPointerCapture(e.pointerId); // 점을 벗어나도 계속 따라오게
    // 고른 사람 중 하나를 잡으면 모두 함께, 고르지 않은 사람을 잡으면 그 사람만 움직인다
    const movers = picked.includes(id) ? picked : [id];
    gesture.current = {
      person: show.people.find((p) => p.id === id),
      piece: show.setPieces.find((p) => p.id === pieceId),
      bases: id ? Object.fromEntries(movers.map((m) => [m, standing(m)])) : {},
      grab: toStage(e),
      pixel: { x: e.clientX, y: e.clientY },
      moved: false,
      offsets: [{ x: 0, y: 0 }], // 잡은 곳에서 얼마나 움직였는지 차례로 쌓는다
    };
  }

  function offsetFor(e) {
    const { bases, grab } = gesture.current;
    const now = toStage(e);
    return clampOffset(Object.values(bases), { x: now.x - grab.x, y: now.y - grab.y });
  }

  // 대도구를 옮긴 자리. 윙으로는 나가지 않는다
  function pieceSpot(e) {
    const { piece, grab } = gesture.current;
    const now = toStage(e);
    return clampPoint({ x: piece.x + now.x - grab.x, y: piece.y + now.y - grab.y }, STAGE_X);
  }

  function move(e) {
    const g = gesture.current;
    if (!g) return;
    if (!g.moved && distance(g.pixel, { x: e.clientX, y: e.clientY }) < DRAG_PIXELS) return;
    g.moved = true;
    if (g.piece) {
      const spot = pieceSpot(e);
      setPieceDraft({ id: g.piece.id, ...spot });
      return onDragText(`${g.piece.name} → ${positionLabel(spot)}`);
    }
    if (!g.person) return setBox({ a: g.grab, b: toStage(e) }); // 빈 곳에서 끌면 선택 네모

    // 손이 빠르면 브라우저가 여러 번의 움직임을 하나로 묶는다. 묶인 것을 풀어 모두 읽는다.
    const steps = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const step of steps.length ? steps : [e]) {
      const offset = offsetFor(step);
      if (distance(g.offsets.at(-1), offset) > POINT_GAP) g.offsets.push(offset);
    }
    const offsets = [...g.offsets, offsetFor(e)];
    const paths = Object.fromEntries(
      Object.entries(g.bases).map(([id, base]) => [id, offsets.map((o) => ({ x: base.x + o.x, y: base.y + o.y }))]),
    );
    setDraft(paths);
    const count = Object.keys(paths).length;
    const together = count > 1 ? ` (${count}명 함께)` : "";
    onDragText(`${g.person.name} → ${positionLabel(paths[g.person.id].at(-1))}${together}`);
  }

  function finish(e) {
    const g = gesture.current;
    if (!g) return;
    if (!g.moved) {
      if (g.person) onPick(g.person.id, e.shiftKey);
      else {
        const clicked = toStage(e);
        const spot = clampPoint(clicked);
        onClickFloor(distance(clicked, spot) < MISS ? spot : null); // 무대 바깥 여백이면 null
      }
    } else if (g.person) {
      const end = offsetFor(e);
      if (placing) {
        const moved = Object.entries(g.bases).map(([id, base]) => [id, { x: base.x + end.x, y: base.y + end.y }]);
        onPlace(Object.fromEntries(moved));
      } else onDraw(pathsFrom(g.bases, [...g.offsets, end]));
    } else if (g.piece) {
      onMovePiece(g.piece, pieceSpot(e));
    } else {
      const positions = Object.fromEntries(show.people.map((p) => [p.id, standing(p.id)]));
      onPickMany(idsInBox(positions, g.grab, toStage(e)));
    }
    cancel();
  }

  function cancel() {
    gesture.current = null;
    setDraft(null);
    setPieceDraft(null);
    setBox(null);
    onDragText(null);
  }

  // 그리는 중에는 "지금 손을 떼면 이렇게 된다"는 장면을 미리 만들어 보여 준다
  const view = draft && !placing ? addMoves(show, cueId, draft, "draft") : { show, cueId };
  const index = view.show.cues.findIndex((c) => c.id === view.cueId);
  const previousId = view.show.cues[index - 1]?.id;

  // 재생 중이면 자기 길 위의 자리. 무대 뒤로 가는 길은 도착 자리에 바로 나타난다.
  function dotPosition(person) {
    if (placing) return draft?.[person.id]?.at(-1) ?? person.start;
    const path = progress === null ? null : shownPath(show, person.id, cueId);
    return path && !isBackstage(path) ? pointAlong(path, progress) : positionAt(view.show, person.id, view.cueId);
  }

  // 나중에 그린 것이 위에 올라온다. 고른 사람을 맨 뒤로 보내 맨 위에 보이게 한다.
  const isStrong = (person) => picked.includes(person.id) || Boolean(draft?.[person.id]); // 진하고 크게 보일 사람
  const layer = (person) => (person.id === focusId ? 2 : isStrong(person) ? 1 : 0);
  const people = [...show.people].sort((a, b) => layer(a) - layer(b));

  return (
    <svg
      ref={svgRef}
      className="stage"
      viewBox="-640 -40 1280 620"
      aria-label="위에서 내려다본 무대"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={cancel}
    >
      <StageFloor />
      {show.setPieces.map((piece) => {
        const { x, y } = pieceDraft?.id === piece.id ? pieceDraft : piece;
        return (
          <g key={piece.id} data-piece={piece.id} className="piece">
            <rect x={X(x) - 38} y={Y(y) - 24} width="76" height="48" rx="4" />
            <text x={X(x)} y={Y(y) + 5}>{piece.name}</text>
          </g>
        );
      })}
      {!placing &&
        people.map((person) => (
          <g key={person.id} className={isStrong(person) ? undefined : "soft"}>
            {previousId && <PathLine person={person} path={shownPath(view.show, person.id, previousId)} faint />}
            <PathLine person={person} path={shownPath(view.show, person.id, view.cueId)} />
          </g>
        ))}
      {people.map((person) => {
        const { x, y } = dotPosition(person);
        return (
          <g key={person.id} data-person={person.id} className={isStrong(person) ? "dot" : "dot soft"}>
            <circle cx={X(x)} cy={Y(y)} r="30" fill="transparent" />
            <circle cx={X(x)} cy={Y(y)} r={isStrong(person) ? 22 : 17} fill={person.color} stroke={person.color} className="body" />
            <DotName name={person.name} x={X(x)} y={Y(y)} />
          </g>
        );
      })}
      {box && (
        <rect
          x={X(Math.min(box.a.x, box.b.x))}
          y={Y(Math.max(box.a.y, box.b.y))}
          width={Math.abs(box.a.x - box.b.x) * UNIT}
          height={Math.abs(box.a.y - box.b.y) * UNIT}
          className="pick-box"
        />
      )}
    </svg>
  );
}

// 두 글자까지는 점 안에, 더 길면 점 위에 적는다
function DotName({ name, x, y }) {
  const inside = [...name].length <= 2;
  return <text x={x} y={inside ? y + 5 : y - 28} className={inside ? "dot-name" : "dot-name outside"}>{name}</text>;
}

const toLine = (path) => "M" + path.map((p) => `${X(p.x)} ${Y(p.y)}`).join("L");

function PathLine({ person, path, faint = false }) {
  if (!path || isBackstage(path)) return null;
  if (faint) return <path d={toLine(path)} stroke={person.color} className="path faint" />;
  const arrow = `arrow-${person.id}`;
  return (
    <>
      <marker id={arrow} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M0 0L10 5L0 10z" fill={person.color} />
      </marker>
      <circle cx={X(path[0].x)} cy={Y(path[0].y)} r="16" stroke={person.color} className="origin" />
      <path d={toLine(trimEnd(path, ARROW_GAP))} stroke={person.color} className="path" markerEnd={`url(#${arrow})`} />
    </>
  );
}

function StageFloor() {
  return (
    <g className="floor">
      <rect x="-600" y="0" width="1200" height="500" className="wing" />
      <rect x="-500" y="0" width="1000" height="500" className="boards" />
      <line x1="0" y1="0" x2="0" y2="500" className="center-line" />
      {NUMBERS.map((n) => (
        <g key={n}>
          <NumberMark x={n} />
          {n > 0 && <NumberMark x={-n} />}
          <line x1="-5" x2="5" y1={Y(n)} y2={Y(n)} className="tick" />
          <text x="10" y={Y(n) + (n === 10 ? 16 : n === 0 ? -5 : 5)} className="up-number">{n}</text>
        </g>
      ))}
      <text x="-550" y="28" className="label">하수</text>
      <text x="550" y="28" className="label">상수</text>
      <text x="0" y="-12" className="label">업 (무대 안쪽)</text>
      <text x="0" y="560" className="label">다운 (객석 쪽)</text>
    </g>
  );
}

function NumberMark({ x }) {
  return (
    <>
      <line x1={X(x)} x2={X(x)} y1="500" y2="508" className="tick" />
      <text x={X(x)} y="528" className="label">{Math.abs(x)}</text>
    </>
  );
}
