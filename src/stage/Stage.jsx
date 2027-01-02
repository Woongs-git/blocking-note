import { useEffect, useRef, useState } from "react";
import Bubbles from "./Bubbles.jsx";
import Piece, { PIECE_COLOR, PieceHandles, PieceSketch } from "./Piece.jsx";
import StageFloor from "./StageFloor.jsx";
import Rulers from "./Ruler.jsx";
import { ViewTools } from "./StageZoom.jsx";
import { pathOf, positionAt, trailOf } from "../model/stage/act.js";
import { KEYS } from "../common/keys.js";
import { listenWheel } from "../common/wheel.js";
import { FULL, fitView, homeView, moveView, stageScale, viewBox, viewSize, zoomAt, zoomToBox } from "../model/stage/camera.js";
import { EPS, endOf, membersOf, moversOf, overlaps } from "../model/flow/flow.js";
import { isCommand, isTextField } from "../model/common/keys.js";
import { distance, finishPath, isBehind, pointAlong, trimEnd } from "../model/stage/path.js";
import { boxPiece, fullPiece, isHandleBelow, movePiece, outlinePiece, readyPiece, resizePiece, sizeText, snapPoint, turnPiece } from "../model/stage/piece.js";
import { BACK, clamp, clampOffset, clampPoint, idsInBox, positionLabel } from "../model/stage/stage.js";

const DRAG_PIXELS = 5; // 이보다 적게 움직이면 클릭
const POINT_GAP = 0.1; // 길에 점을 찍는 간격(미터)
const MISS = 0.3; // 가장자리를 살짝 벗어난 클릭까지는 무대로 봐 준다(미터)
const CLOSE = 14; // 첫 꼭짓점에서 이만큼 가까이 누르면 모양을 닫는다(그림의 칸)
const HANDLE = 44; // 대도구를 돌리는 손잡이가 나온 길이(그림의 칸)
const TOOL_GUIDE = { aim: "끌기: 확대할 영역 지정", hand: "끌기: 무대 이동 / 손 버튼 다시 누르기: 그리기로 복귀" };

// 손이 빠르면 브라우저가 여러 번의 움직임을 하나로 묶는다. 묶인 것을 풀어 모두 읽는다
function stepsOf(e) {
  const steps = e.nativeEvent.getCoalescedEvents?.() ?? [];
  return steps.length ? steps : [e];
}

export default function Stage({
  show, act, now, selected, joined, pickedItem, pickedPiece, pushing, playing, paths, grid, gridSize, stepping, drawing, snap, backstage,
  onPick, onPickMany, onDraw, onPlace, onClickFloor, onClickOutside, onPickPiece, onJoinPiece, onPushPiece, onChangePiece, onDrawPiece, onStopDrawing, onDragText, onTogglePaths, onToggleGrid, onGridSize, onToggleBackstage, adds, children,
}) {
  const { stage } = show;
  const back = backstage ? BACK : 0; // 화면에 보이는 백스테이지의 깊이
  const seen = { ...stage, depth: stage.depth + back }; // 화면에 담을 크기
  const svgRef = useRef(null);
  const gesture = useRef(null); // 누르고 있는 동안의 정보. 화면을 다시 그리지 않아도 바로 바뀐다
  const [placing, setPlacing] = useState(false); // 시작 자리로 끄는 중인지. 그동안 길을 감춘다
  const [draft, setDraft] = useState(null); // 그리는 중인 길 { [personId]: path }
  const [pieceDraft, setPieceDraft] = useState(null); // 옮기거나 고치는 중인 대도구 { id, 바뀌는 것 }
  const [sketch, setSketch] = useState(null); // 끌어서 그리는 중인 대도구 { piece } 또는 { line }
  const [corners, setCorners] = useState([]); // 직접 그리기에서 눌러 찍은 꼭짓점
  const [hover, setHover] = useState(null); // 다음 꼭짓점이 찍힐 곳
  const [box, setBox] = useState(null); // 끌고 있는 선택 네모 { a, b }

  const home = homeView(stage, seen);
  const [moved, setCamera] = useState(null); // 확대하거나 옮겨서 보는 곳. null이면 기본 화면
  const camera = moved ?? home;
  const changeCamera = (fn) => setCamera((c) => fn(c ?? home));
  const view = { ...fitView(camera, seen), ...viewSize(seen) };
  const isHome = ["zoom", "x", "y"].every((key) => Math.abs(view[key] - home[key]) < 0.01);

  // 백스테이지는 기본 화면의 위쪽 밖에 있다. 안 보일 때 누르면 보이게 물러나고, 보일 때 누르면 끄고 기본 화면으로 돌아온다
  const showsBackstage = backstage && !isHome;
  function toggleBackstage() {
    setCamera(showsBackstage ? null : FULL);
    if (showsBackstage || !backstage) onToggleBackstage();
  }

  // 무대 위에서 끌 때 무엇을 할지. null이면 길 그리기와 고르기, "aim"은 돋보기, "hand"는 무대 옮기기
  const [tool, setTool] = useState(null);

  function choose(next) {
    setTool(next);
    onDragText(TOOL_GUIDE[next] ?? null);
  }

  // 전체가 보이면 옮길 곳이 없으니 손을 끈다
  useEffect(() => {
    if (tool === "hand" && view.zoom <= 1) choose(null);
  }, [tool, view.zoom]);

  // 돋보기나 손을 켠 동안의 Esc는 그것만 끈다. 고른 배역까지 취소하지 않게 먼저 받는다
  useEffect(() => {
    if (!tool) return;
    function escape(e) {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      cancel();
      choose(null);
    }
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [tool]);

  useEffect(() => {
    setCorners([]);
    setHover(null);
  }, [drawing]);

  // 대도구를 그리는 동안의 자판. 다른 일(되돌리기, 지우기)보다 먼저 받는다
  useEffect(() => {
    if (!drawing || tool) return;
    function onKey(e) {
      const typing = isTextField(e.target) || e.target.closest?.("dialog, select");
      const isBack = e.key === "Delete" || e.key === "Backspace" || (isCommand(e) && e.code === "KeyZ");
      if (typing) return;
      if (e.key === "Escape") {
        cancel();
        onStopDrawing();
      } else if (corners.length > 0 && e.key === "Enter") closeCorners();
      else if (corners.length > 0 && isBack) setCorners(corners.slice(0, -1));
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  function closeCorners() {
    if (corners.length >= 3) onDrawPiece(outlinePiece(corners));
  }

  // 두 손가락을 벌리거나 ⌘(Ctrl)+휠이면 가리킨 곳을 기준으로 확대하고, 두 손가락으로 밀면 옮긴다. 그리는 중에는 움직이지 않는다
  // 마우스 휠은 브라우저에서 트랙패드로 미는 것과 똑같아 보여서, 휠만 굴려도 옮겨진다
  useEffect(() => {
    const svg = svgRef.current;
    function zoom(factor, e) {
      if (gesture.current) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      const box = svg.viewBox.baseVal;
      const at = { x: p.x - box.x, y: p.y - box.y };
      changeCamera((c) => zoomAt(c, c.zoom * factor, at, seen));
    }
    return listenWheel(svg, {
      onPinch: zoom,
      onScroll(dx, dy) {
        const pixel = svg.getScreenCTM().a; // 그림의 한 칸이 화면에서 몇 픽셀인지
        if (!gesture.current) changeCamera((c) => moveView(c, { x: dx / pixel, y: dy / pixel }, seen));
        return true;
      },
    });
  }, [seen.width, seen.depth, seen.wing, seen.wingLeft, seen.wingRight]);

  // 1미터가 그림에서 scale칸. 확대하면 scale만 커지고 점과 글자의 크기는 그대로다. 그림(SVG)은 y가 아래로 커지므로 업 방향을 뒤집는다.
  const scale = stageScale(seen) * view.zoom;
  const X = (x) => x * scale;
  const Y = (y) => 500 - y * scale;
  const dotSize = clamp(scale * 0.4, 8, 21); // 아주 큰 무대에서는 점이 겹치지 않게 줄인다

  const standing = (id) => positionAt(act, id, now, stage);

  // "지금" 있는 자리의 대도구
  function shownPiece(piece) {
    const { x, y } = standing(piece.id);
    return { ...piece, x, y };
  }

  // 화면 픽셀 → 무대 좌표
  function toStage(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svgRef.current.getScreenCTM().inverse());
    return { x: p.x / scale, y: (500 - p.y) / scale };
  }

  function start(e) {
    if (gesture.current) return;
    // 손을 켰거나, 마우스 가운데 버튼(휠)을 누른 채 끌면 무대를 옮긴다
    if ((tool === "hand" && e.button === 0) || e.button === 1) {
      svgRef.current.setPointerCapture(e.pointerId);
      gesture.current = { panFrom: camera, pixel: { x: e.clientX, y: e.clientY } };
      return;
    }
    if (e.button !== 0) return;
    if (tool === "aim") {
      svgRef.current.setPointerCapture(e.pointerId);
      gesture.current = { aiming: true, grab: toStage(e), pixel: { x: e.clientX, y: e.clientY }, moved: false };
      return;
    }
    if (playing) return;
    if (drawing) {
      svgRef.current.setPointerCapture(e.pointerId);
      const spot = drawSpot(e);
      gesture.current = { drawing, grab: spot, trail: [spot], pixel: { x: e.clientX, y: e.clientY }, moved: false };
      return;
    }
    const handle = e.target.closest("[data-handle]")?.dataset.handle; // 고른 대도구의 손잡이
    const personId = e.target.closest("[data-person]")?.dataset.person;
    const pieceId = e.target.closest("[data-piece]")?.dataset.piece;
    svgRef.current.setPointerCapture(e.pointerId); // 점을 벗어나도 계속 따라오게
    // 고른 사람 중 하나를 잡으면 모두 함께, 고르지 않은 사람을 잡으면 그 사람만 움직인다
    const piece = handle ? pickedPiece : act.setPieces.find((p) => p.id === pieceId);
    const push = piece && !handle && !isCommand(e) && piece.id === pushing; // 자리를 바꾸는 대신 움직이는 길을 그린다
    const together = selected.includes(personId) || (!handle && joined.includes(pieceId)); // 함께 고른 배역과 대도구
    const movers = together ? selected : personId ? [personId] : [];
    const carried = together ? joined : [];
    gesture.current = {
      personId,
      handle,
      piece: piece && shownPiece(piece),
      push,
      place: isCommand(e), // ⌘(Ctrl)를 누른 채 끌면 길을 그리지 않고 시작 자리를 옮긴다
      together,
      movers,
      carried,
      bases: Object.fromEntries((push ? [piece.id] : [...movers, ...carried]).map((id) => [id, standing(id)])),
      grab: toStage(e),
      pixel: { x: e.clientX, y: e.clientY },
      moved: false,
      offsets: [{ x: 0, y: 0 }], // 잡은 곳에서 얼마나 움직였는지 차례로 쌓는다
    };
  }

  function offsetFor(e) {
    const { bases, grab } = gesture.current;
    const point = toStage(e);
    return clampOffset(Object.values(bases), { x: point.x - grab.x, y: point.y - grab.y }, stage, back); // 숨긴 백스테이지로는 가지 않는다
  }

  // 대도구는 보이는 곳(무대, 윙, 백스테이지)에만 그린다
  const drawSpot = (e) => clampPoint(toStage(e), stage, back);

  // 대도구를 끌어서 바뀐 것: 손잡이에 따라 방향이나 크기, 손잡이가 아니면 자리
  function pieceChange(e) {
    const { grab, handle } = gesture.current;
    const piece = fullPiece(gesture.current.piece);
    const point = toStage(e);
    if (handle === "turn") return { angle: turnPiece(piece, point, isHandleBelow(piece, seen, HANDLE / scale)) };
    if (handle) {
      const [i, j] = handle.split(",").map(Number);
      return resizePiece(piece, { i, j }, point, snap);
    }
    return movePiece(piece, { x: point.x - grab.x, y: point.y - grab.y }, stage, snap, back);
  }

  function finishPiece(g, e) {
    const spot = drawSpot(e);
    if (g.drawing !== "free") return onDrawPiece(g.moved ? boxPiece(g.drawing, g.grab, spot, snap) : readyPiece(g.drawing, snapPoint(spot, snap)));
    if (g.moved && corners.length === 0) {
      const outline = finishPath([...g.trail, spot]);
      if (outline?.length >= 3) onDrawPiece(outlinePiece(outline));
      return;
    }
    const corner = snapPoint(spot, snap);
    const same = (p) => p.x === corner.x && p.y === corner.y;
    if (corners.length >= 3 && (same(corners[0]) || distance(corners[0], spot) * scale < CLOSE)) return closeCorners();
    if (!corners.some(same)) setCorners([...corners, corner]);
  }

  function move(e) {
    const g = gesture.current;
    if (!g) {
      if (corners.length > 0) setHover(snapPoint(drawSpot(e), snap));
      return;
    }
    if (g.panFrom) {
      const { a } = svgRef.current.getScreenCTM();
      return setCamera(moveView(g.panFrom, { x: (g.pixel.x - e.clientX) / a, y: (g.pixel.y - e.clientY) / a }, seen));
    }
    if (!g.moved && distance(g.pixel, { x: e.clientX, y: e.clientY }) < DRAG_PIXELS) return;
    g.moved = true;
    setPlacing(Boolean(g.place && (g.personId || g.together)));
    if (g.drawing) {
      if (g.drawing !== "free") {
        const piece = boxPiece(g.drawing, g.grab, drawSpot(e), snap);
        setSketch({ piece });
        return onDragText(sizeText(piece));
      }
      if (corners.length > 0) return; // 꼭짓점을 찍는 중에는 끌어도 선을 그리지 않는다
      for (const step of stepsOf(e)) {
        const spot = drawSpot(step);
        if (distance(g.trail.at(-1), spot) > POINT_GAP) g.trail.push(spot);
      }
      return setSketch({ line: [...g.trail] });
    }
    if (g.piece && !g.push && !g.together) {
      const changes = pieceChange(e);
      setPieceDraft({ id: g.piece.id, ...changes });
      if (g.handle === "turn") return onDragText(`${g.piece.name}: ${changes.angle}°`);
      return onDragText(g.handle ? `${g.piece.name}: ${sizeText(changes)}` : `${g.piece.name} → ${positionLabel(changes, stage)}`);
    }
    if (!g.personId && !g.push && !g.together) return setBox({ a: g.grab, b: toStage(e) }); // 빈 곳에서 끌면 선택 네모

    for (const step of stepsOf(e)) {
      const offset = offsetFor(step);
      if (distance(g.offsets.at(-1), offset) > POINT_GAP) g.offsets.push(offset);
    }
    const offsets = [...g.offsets, offsetFor(e)];
    setDraft(Object.fromEntries(
      Object.entries(g.bases).map(([id, base]) => [id, offsets.map((o) => ({ x: base.x + o.x, y: base.y + o.y }))]),
    ));
    const base = g.bases[g.personId ?? g.piece.id];
    const end = offsets.at(-1);
    const withPieces = g.carried.length > 0 ? `과 대도구 ${g.carried.length}개` : "";
    const together = g.movers.length + g.carried.length > 1 ? ` (${g.movers.length}명${withPieces} 함께)` : "";
    const { name } = !g.personId ? g.piece : show.people.find((p) => p.id === g.personId);
    onDragText(`${name} → ${positionLabel({ x: base.x + end.x, y: base.y + end.y }, stage)}${together}`);
  }

  function finish(e) {
    const g = gesture.current;
    if (!g) return;
    if (g.panFrom) return cancel();
    if (g.aiming) {
      const a = g.grab;
      const b = toStage(e);
      if (g.moved) {
        const area = { x: X(Math.min(a.x, b.x)), y: Y(Math.max(a.y, b.y)), width: X(Math.abs(a.x - b.x)), height: X(Math.abs(a.y - b.y)) };
        changeCamera((c) => zoomToBox(c, area, seen));
      } else changeCamera((c) => zoomAt(c, c.zoom * 1.5, { x: X(a.x) - view.x, y: Y(a.y) - view.y }, seen)); // 끌지 않고 누르기만 했을 때
      cancel();
      return choose(null);
    }
    if (g.drawing) {
      finishPiece(g, e);
      return cancel();
    }
    if (!g.moved) {
      if (g.handle) return cancel();
      if (g.personId) onPick(g.personId, e.shiftKey);
      else if (g.piece && e.shiftKey && selected.length > 0) onJoinPiece(g.piece);
      else if (g.piece && (selected.length === 0 || g.together)) onPickPiece(g.piece); // 인물을 골랐으면 아래에서 그 위로 걸어간다
      else {
        const clicked = toStage(e);
        const spot = clampPoint(clicked, stage, back);
        if (distance(clicked, spot) < MISS) onClickFloor(spot);
        else onClickOutside(); // 무대 바깥 여백
      }
    } else if (g.personId || g.together) {
      const end = offsetFor(e);
      if (g.place) onPlace(Object.fromEntries(Object.entries(g.bases).map(([id, b]) => [id, { x: b.x + end.x, y: b.y + end.y }])));
      else onDraw(g.movers, [...g.offsets, end], g.carried);
    } else if (g.push) {
      onPushPiece(g.piece, [...g.offsets, offsetFor(e)]);
    } else if (g.piece) {
      onChangePiece(g.piece, pieceChange(e), Boolean(g.handle));
    } else {
      onPickMany(idsInBox(Object.fromEntries(people.map((p) => [p.id, standing(p.id)])), g.grab, toStage(e)));
    }
    cancel();
  }

  function cancel() {
    gesture.current = null;
    setDraft(null);
    setPlacing(false);
    setPieceDraft(null);
    setSketch(null);
    setBox(null);
    onDragText(TOOL_GUIDE[tool] ?? null);
  }

  // "지금" 일어나는 이동. 막대를 골랐으면 그 막대와 동시에 일어나는 이동
  function isShown(item) {
    if (item.type !== "move" || (!paths && item !== pickedItem)) return false;
    if (pickedItem) return item === pickedItem || overlaps(item, pickedItem.t, endOf(pickedItem));
    if (stepping) return item.t <= now + EPS && endOf(item) > now + EPS;
    return now < EPS ? item.t < EPS : item.t < now - EPS && endOf(item) >= now - EPS;
  }

  // 한 사람만 골랐으면 그 사람이 이 장에서 걷는 길을 모두 보인다. 막대를 골랐거나 새 길을 그리는 동안에는 그 길만 보이게 감춘다
  const trailId = paths && selected.length === 1 && !pickedItem && !draft && !placing ? selected[0] : null;
  const trail = trailId ? trailOf(act, trailId, now, stage).filter(({ path }) => backstage || !isBehind(path, stage)) : [];
  const pathD = (path) => "M" + path.map((p) => `${X(p.x)} ${Y(p.y)}`).join("L");

  const isDim = (id) => selected.length > 0 && !selected.includes(id) && !joined.includes(id);
  const lines = placing
    ? []
    : act.items.filter(isShown).flatMap((item) =>
        moversOf(item).filter((id) => !draft?.[id] && id !== trailId).map((id) => ({ key: `${item.id}-${id}`, id, path: pathOf(act, item, id, stage) })),
      );
  if (draft && !placing) lines.push(...Object.entries(draft).map(([id, path]) => ({ key: `draft-${id}`, id, path })));

  // 백스테이지를 숨기면 거기 있는 사람과 대도구도 보이지 않는다
  const isSeen = ({ y }) => y <= seen.depth;

  // 큰 것부터 그려서, 단상 위의 의자처럼 작은 것이 위에 보이고 눌리게 한다
  const drafted = (piece) => fullPiece({ ...piece, ...draft?.[piece.id]?.at(-1), ...(pieceDraft?.id === piece.id && pieceDraft) });
  const area = (piece) => fullPiece(piece).w * fullPiece(piece).d;
  const pieces = act.setPieces.map(shownPiece).filter(isSeen).sort((a, b) => area(b) - area(a));
  const sketchLine = sketch?.line ?? (corners.length > 0 ? [...corners, ...(hover ? [hover] : [])] : null);

  // 나중에 그린 것이 위에 올라온다. 고른 사람을 맨 위에 보이게 한다
  const people = show.people.filter((p) => isSeen(draft?.[p.id]?.at(-1) ?? standing(p.id))).sort((a, b) => selected.includes(a.id) - selected.includes(b.id));
  const colorOf = (id) => show.people.find((p) => p.id === id)?.color ?? PIECE_COLOR;

  return (
    <div className="stage-area">
      <div className="tool-side" role="group" aria-label="무대 도구">
        {adds}
        <ViewTools paths={paths} onTogglePaths={onTogglePaths} grid={grid} gridSize={gridSize} onToggleGrid={onToggleGrid} onGridSize={onGridSize} backstage={showsBackstage} onToggleBackstage={toggleBackstage} zoom={view.zoom} isHome={isHome} tool={tool} onTool={(name) => choose(tool === name ? null : name)} onHome={() => { setCamera(null); if (tool === "hand") choose(null); }} />
      </div>
      <svg
        ref={svgRef}
        className={tool ? `stage ${tool}` : drawing ? "stage draw" : "stage"}
        viewBox={viewBox(camera, seen)}
        aria-label="위에서 내려다본 무대"
        onPointerDown={start}
        onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }} // 윈도우에서 휠을 누르면 자동 스크롤이 켜지는 것을 막는다
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={cancel}
        onContextMenu={() => gesture.current && cancel()} // 맥의 Ctrl+클릭. 메뉴가 뜨면 손을 뗀 것을 알 수 없다
      >
        <defs>
          {[...show.people, ...act.setPieces].map((p) => (
            <marker key={p.id} id={`arrow-${p.id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto" overflow="visible">
              <path d="M0 0L10 5L0 10z" fill={colorOf(p.id)} />
            </marker>
          ))}
        </defs>
        <StageFloor stage={stage} back={back} grid={grid ? gridSize : 0} scale={scale} numbered={false} />

        {pieces.map((piece) => <Piece key={piece.id} piece={drafted(piece)} scale={scale} picked={(pickedPiece?.id ?? pickedItem?.pieceId) === piece.id || joined.includes(piece.id)} />)}

        {/* 갈 길을 먼저 모두 깔고, 온 길을 그 위에 그린다 */}
        {trail.map(({ id, path }) => (
          <g key={`ahead-${id}`} className={isBehind(path, stage) ? "walk ahead behind" : "walk ahead"} stroke={colorOf(trailId)}>
            <path className="halo" d={pathD(path)} />
            <path d={pathD(path)} />
            <circle cx={X(path.at(-1).x)} cy={Y(path.at(-1).y)} r={dotSize * 0.4} />
          </g>
        ))}
        {trail.filter(({ walked }) => walked).map(({ id, path, walked }) => (
          <g key={`walked-${id}`} className={isBehind(path, stage) ? "walk behind" : "walk"} stroke={colorOf(trailId)}>
            <path className="halo" d={pathD(walked)} />
            <path d={pathD(walked)} />
          </g>
        ))}

        {lines.filter(({ path }) => backstage || !isBehind(path, stage)).map(({ key, id, path }) => {
          const d = pathD(trimEnd(path, (dotSize + 5) / scale));
          return (
            <g key={key} className={isBehind(path, stage) ? "walk behind" : "walk"} stroke={colorOf(id)} opacity={isDim(id) ? 0.35 : 1}>
              <path className="halo" d={d} />
              <circle cx={X(path[0].x)} cy={Y(path[0].y)} r={dotSize * 0.75} />
              <path d={d} markerEnd={`url(#arrow-${id})`} />
            </g>
          );
        })}

        {people.map((person) => {
          const { x, y } = draft?.[person.id]?.at(-1) ?? standing(person.id);
          const label = person.mark ?? [...person.name].slice(0, 4).join("");
          return (
            <g key={person.id} data-person={person.id} className={selected.includes(person.id) ? "dot picked" : "dot"} transform={`translate(${X(x)} ${Y(y)})`}>
              <title>{`${person.name}\n끌기: 길 그리기\nShift+누르기: 함께 선택\n${KEYS.command}+끌기, 선택 후 ${KEYS.command}+화살표: 시작 자리 이동\n선택 후 Delete: 삭제`}</title>
              <circle r={dotSize + 11} fill="transparent" />
              <circle r={dotSize} className="body" fill={person.color} />
              <text y={dotSize * 0.3} fontSize={dotSize * ([0.86, 0.86, 0.86, 0.62][label.length] ?? 0.55)}>{label}</text>
            </g>
          );
        })}

        {!placing && (
          <Bubbles
            show={show}
            act={act}
            scale={scale}
            backstage={backstage}
            now={now}
            at={pickedItem?.type === "line" ? pickedItem.t : now}
            spotAt={(id, t) => {
              const { x, y } = positionAt(act, id, t, stage);
              return { x: X(x), y: Y(y) };
            }}
            walkDots={(t) =>
              act.items.filter((i) => i.type === "move" && i.t <= t + EPS && endOf(i) >= t - EPS).flatMap((i) =>
                membersOf(i).map((id) => pathOf(act, i, id, stage)).filter((path) => backstage || !isBehind(path, stage)).flatMap((path) =>
                  Array.from({ length: 13 }, (_, n) => pointAlong(path, n / 12)).map((p) => ({ x: X(p.x), y: Y(p.y) })),
                ),
              )
            }
            dotSize={dotSize}
            view={view}
            faded={Boolean(draft || pieceDraft || box || drawing)}
          />
        )}

        {pickedPiece && isSeen(shownPiece(pickedPiece)) && !playing && !drawing && !pushing && <PieceHandles piece={drafted(shownPiece(pickedPiece))} scale={scale} below={isHandleBelow(fullPiece(shownPiece(pickedPiece)), seen, HANDLE / scale)} />}
        {drawing && <PieceSketch piece={sketch?.piece} line={sketchLine} corners={corners} scale={scale} />}

        {box && (
          <rect
            className="pick-box"
            x={X(Math.min(box.a.x, box.b.x))}
            y={Y(Math.max(box.a.y, box.b.y))}
            width={X(Math.abs(box.a.x - box.b.x))}
            height={X(Math.abs(box.a.y - box.b.y))}
          />
        )}
      </svg>
      <Rulers svgRef={svgRef} view={view} scale={scale} stage={stage} />
      {children}
    </div>
  );
}
