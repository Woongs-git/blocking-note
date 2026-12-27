import { useEffect, useRef, useState } from "react";
import CueList from "./CueList.jsx";
import LineInput from "./LineInput.jsx";
import Stage from "./Stage.jsx";
import Toolbar from "./Toolbar.jsx";
import { pathsFrom } from "./model/path.js";
import { playbackAt, rowLengths } from "./model/playback.js";
import {
  addLine, addMoves, addPerson, addSetPiece, editCue, moveCue, positionAt, removeCue, removeMove, removePerson,
  removeSetPiece, renamePerson, setStarts, updateSetPiece,
} from "./model/show.js";
import { useShow } from "./useShow.js";

const WARNINGS = {
  broken: "저장된 기록을 읽지 못해 새로 시작했어요. 원본은 따로 남겨 두었어요.",
  unavailable: "지금은 저장할 수 없어요. 창을 닫으면 적은 내용이 사라져요.",
};

export default function App() {
  const {
    show, cueId, change, selectCue, undo, canUndo, focusId, picked, pick, pickMany, speakerId, setSpeaker,
    placing, setPlacing, notice, notify, saveProblem,
  } = useShow();
  const [dragText, setDragText] = useState(null); // 끄는 동안 보여 줄 "나 → 하수 8 · 업 4"
  const [play, setPlay] = useState(null); // 재생 중이면 { index, progress }. 장면 데이터에는 넣지 않는다
  const lineRef = useRef(null); // 대사 칸
  const focus = show.people.find((p) => p.id === focusId); // 고른 사람. 빈 곳을 클릭하면 이 사람이 간다

  // "나" 또는 "3명"
  const whose = (ids) => (ids.length === 1 ? show.people.find((p) => p.id === ids[0]).name : `${ids.length}명`);

  function placeStarts(positions) {
    change((s) => ({ ...s, show: setStarts(s.show, positions) }));
    notify(`${whose(Object.keys(positions))}의 시작 자리를 옮겼어요`);
  }

  const numberOf = (next) => next.show.cues.findIndex((c) => c.id === next.cueId) + 1;

  // 대사 칸의 글을 장면에 넣고, 넣은 뒤의 모습을 돌려준다. 빈칸이면 아무 일도 없다.
  function commitLine(options) {
    const text = lineRef.current.value;
    lineRef.current.value = "";
    const newId = crypto.randomUUID();
    const add = (s) => addLine(s.show, s.cueId, text, newId, { speakerId, ...options });
    change(add);
    return add({ show, cueId });
  }

  function submitLine(options) {
    if (lineRef.current.value.trim()) {
      setPlacing(false);
      notify(`${numberOf(commitLine(options))}번에 대사를 적었어요`);
    }
    lineRef.current.focus();
  }

  function draw(paths) {
    const ids = Object.keys(paths);
    if (ids.length === 0) return; // 거의 안 움직였으면 아무 일도 없다
    const before = commitLine(); // Enter를 잊고 그렸으면, 적어 둔 대사부터 제자리에 넣는다
    const newId = crypto.randomUUID();
    change((s) => addMoves(s.show, s.cueId, paths, newId));

    const number = numberOf(addMoves(before.show, before.cueId, paths, newId));
    notify(`${number}번에 ${whose(ids)}의 동선을 적었어요`);
    lineRef.current.focus();
  }

  // 빈 곳을 클릭하면 지금 자리에서 그곳까지 점 두 개짜리 곧은 길
  function goStraight(point) {
    const from = positionAt(show, focus.id, cueId);
    draw(pathsFrom({ [focus.id]: from }, [{ x: 0, y: 0 }, { x: point.x - from.x, y: point.y - from.y }]));
  }

  function clickFloor(point) {
    if (picked.length > 1) pick(focusId); // 여러 명이면 선택만 푼다. 아무도 움직이지 않는다
    else if (!placing && point) goStraight(point);
  }

  function redraw(person) {
    change((s) => ({ ...s, show: removeMove(s.show, cueId, person.id) }));
    notify(`${person.name}의 길을 지웠어요. 점을 잡고 새로 그려 주세요.`);
  }

  function addNewPerson(name) {
    const id = crypto.randomUUID();
    change((s) => ({ ...s, show: addPerson(s.show, name, id) }));
    pick(id);
    notify(`상수 윙에 ${name.trim()} 점이 생겼어요`);
  }

  function rename(person, name) {
    change((s) => ({ ...s, show: renamePerson(s.show, person.id, name) }));
  }

  function remove(person) {
    change((s) => ({ ...s, show: removePerson(s.show, person.id) }));
    notify(`${person.name}의 점과 동선을 지웠어요. 되돌리기로 살릴 수 있어요.`);
  }

  function addPiece(name) {
    const id = crypto.randomUUID();
    change((s) => ({ ...s, show: addSetPiece(s.show, name, id) }));
    notify(`무대에 ${name.trim()} 대도구를 놓았어요. 끌어서 옮기세요.`);
  }

  function updatePiece(piece, changes) {
    change((s) => ({ ...s, show: updateSetPiece(s.show, piece.id, changes) }));
  }

  function deletePiece(piece) {
    change((s) => ({ ...s, show: removeSetPiece(s.show, piece.id) }));
    notify(`${piece.name} 대도구를 지웠어요. 되돌리기로 살릴 수 있어요.`);
  }

  function deleteCue(id) {
    change((s) => removeCue(s.show, id));
    notify("줄을 지웠어요. 되돌리기로 살릴 수 있어요.");
  }

  function chooseSpeaker(id) {
    setSpeaker(id);
    lineRef.current.focus(); // 고른 다음 바로 대사를 적게
  }

  function goBack() {
    if (!canUndo || dragText || play) return; // 그리거나 재생하는 중에는 되돌리지 않는다
    undo();
    notify("되돌렸어요");
  }

  useEffect(() => {
    function onKeyDown(e) {
      // 한글 입력 상태에서는 e.key가 "ㅋ"일 수 있어서 자판의 위치(code)로 확인한다
      const isUndo = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.code === "KeyZ";
      if (!isUndo) return;
      const field = e.target.closest("input, textarea");
      const emptyLine = field === lineRef.current && field?.value === "";
      if (field && !emptyLine) return; // 글을 쓰는 중이면 글자를 되돌리게 브라우저에 맡긴다
      e.preventDefault();
      goBack();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function select(id) {
    commitLine();
    setPlacing(false);
    selectCue(id);
  }

  // 이전(-1), 다음(+1) 줄로
  function step(by) {
    const { cues } = commitLine().show;
    const target = cues[cues.findIndex((c) => c.id === cueId) + by];
    setPlacing(false);
    if (target) selectCue(target.id);
  }

  function startPlay() {
    commitLine();
    setPlacing(false);
    setPlay({ index: 0, progress: 0 });
  }

  function stopPlay(at) {
    selectCue(show.cues[at].id); // 멈춘 곳의 줄을 고른다
    setPlay(null);
  }

  const playing = play !== null;
  useEffect(() => {
    if (!playing) return;
    const lengths = rowLengths(show);
    const startedAt = performance.now();
    let frame = requestAnimationFrame(tick);
    function tick(now) {
      const at = playbackAt(Math.max(0, now - startedAt), lengths);
      if (at.done) return stopPlay(at.index);
      setPlay(at);
      frame = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const viewId = playing ? show.cues[play.index].id : cueId; // 화면에 보이는 줄
  const index = show.cues.findIndex((c) => c.id === cueId);
  const wordlessRow = index >= 0 && !show.cues[index].line ? index + 1 : null;

  let guide = `점을 잡고 그리면 이어져요. 빈 곳을 클릭하면 ${focus.name} 점이 곧게 가요.`;
  if (picked.length > 1) guide = `고른 ${picked.length}명 중 하나를 잡고 그리면 모두 함께 가요. 빈 곳을 클릭하면 선택이 풀려요.`;
  else if (show.cues.length === 0) guide = "점을 잡고, 걸어간 길을 그대로 그려 보세요.";
  if (playing) guide = "재생 중이에요. 고치려면 정지를 누르세요.";
  if (placing) guide = "점을 끌어서 장면이 시작될 때 서 있는 곳으로 옮기세요.";

  return (
    <div className="app">
      <CueList
        show={show}
        cueId={viewId}
        locked={playing}
        person={focus}
        placing={placing}
        onSelect={select}
        onEdit={(id, changes) => change((s) => ({ ...s, show: editCue(s.show, id, changes) }))}
        onMove={(id, by) => change((s) => ({ ...s, show: moveCue(s.show, id, by) }))}
        onRemove={deleteCue}
        onRedraw={redraw}
        onTogglePlacing={() => setPlacing(!placing)}
      >
        <LineInput
          inputRef={lineRef}
          rowNumber={wordlessRow}
          people={show.people}
          speakerId={speakerId}
          onChooseSpeaker={chooseSpeaker}
          onSubmit={submitLine}
        />
      </CueList>
      <main>
        {saveProblem && <p className="warning" role="alert">{WARNINGS[saveProblem]}</p>}
        <Toolbar
          people={show.people}
          focus={focus}
          picked={picked}
          onPick={pick}
          onAdd={addNewPerson}
          onRename={rename}
          onRemove={remove}
          setPieces={show.setPieces}
          onAddPiece={addPiece}
          onRenamePiece={(piece, name) => updatePiece(piece, { name })}
          onRemovePiece={deletePiece}
          playing={playing}
          hasPrevious={index > 0}
          hasNext={index < show.cues.length - 1}
          hasCues={show.cues.length > 0}
          onStep={step}
          onPlay={startPlay}
          onStop={() => stopPlay(play.index)}
          canUndo={canUndo}
          onUndo={goBack}
        />
        <p className="status" aria-live="polite">{dragText ?? (playing ? guide : notice ?? guide)}</p>
        <Stage
          show={show}
          cueId={viewId}
          progress={play?.progress ?? null}
          focusId={focusId}
          picked={picked}
          placing={placing}
          onPick={pick}
          onPickMany={pickMany}
          onPlace={placeStarts}
          onMovePiece={updatePiece}
          onDraw={draw}
          onClickFloor={clickFloor}
          onDragText={setDragText}
        />
      </main>
    </div>
  );
}
